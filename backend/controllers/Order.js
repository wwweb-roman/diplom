const { query, withTransaction } = require("../db")
const { getBasket } = require("./Basket")
const {
    normalizePromoCode,
    findPromoForUpdate,
    assertPromoUsable,
    calculatePromoDiscount
} = require("./PromoCode")
const { ensurePaymentAttempt, refundOrderPayment } = require("./Payment")
const { sendOrderEmail, ORDER_STATUS_EMAIL_KEYS } = require("../helpers/order-emails")

const ORDER_STATUSES = ["new", "processing", "done", "cancelled"]
const DELIVERY_METHODS = ["pickup", "courier"]
const PAYMENT_METHODS = ["online", "card", "cash"]

// Доставка: самовывоз бесплатный, курьер стоит COURIER_COST и бесплатен от FREE_DELIVERY_FROM
const COURIER_COST = 499
const FREE_DELIVERY_FROM = 10000

class OrderError extends Error {
    constructor(message, status) {
        super(message)
        this.status = status
    }
}

// Та же формула, что и на витрине: цена со скидкой, округление вниз
const calculateUnitPrice = (price, discount) => Math.floor((price / 100) * (100 - discount))

const mapHistoryEntry = (row) => ({
    _id: row.id ?? null,
    status: row.status,
    comment: row.comment || "",
    changed_by_name: row.changed_by_name || "",
    createdAt: row.created_at
})

// Для старых заказов без записей истории показываем хотя бы создание заказа
const fallbackHistory = (order) => [{
    id: null,
    status: "new",
    comment: "Заказ оформлен",
    changed_by_name: order.customer_name || "",
    created_at: order.created_at
}]

const formatOrder = (order, items, history = []) => {
    const itemsTotal = items.reduce(
        (sum, item) => sum + calculateUnitPrice(item.price, item.discount) * item.quantity,
        0
    )

    return {
        _id: order.id,
        user: order.user_id,
        user_name: order.user_name ?? null,
        user_login: order.user_login ?? null,
        status: order.status,
        total: order.total,
        items_total: itemsTotal,
        delivery_method: order.delivery_method,
        delivery_cost: order.delivery_cost,
        payment_method: order.payment_method,
        customer_name: order.customer_name,
        phone: order.phone,
        city: order.city,
        address: order.address,
        comment: order.comment,
        promo_code: order.promo_code || "",
        promo_discount: order.promo_discount || 0,
        payment_status: order.payment_status || "unpaid",
        paid_at: order.paid_at || null,
        createdAt: order.created_at,
        status_history: (history.length > 0 ? history : fallbackHistory(order)).map(mapHistoryEntry),
        items: items.map((item) => ({
            _id: item.id,
            product_id: item.product_id,
            title: item.title,
            price: item.price,
            discount: item.discount,
            quantity: item.quantity,
            total: calculateUnitPrice(item.price, item.discount) * item.quantity
        }))
    }
}

// Проверка контактных данных и способов доставки/оплаты
const validateCheckout = (data = {}) => {
    const customer_name = typeof data.customer_name === "string" ? data.customer_name.trim() : ""
    const phone = typeof data.phone === "string" ? data.phone.trim() : ""
    const delivery_method = data.delivery_method
    const payment_method = data.payment_method
    const city = typeof data.city === "string" ? data.city.trim() : ""
    const address = typeof data.address === "string" ? data.address.trim() : ""
    const comment = typeof data.comment === "string" ? data.comment.trim().slice(0, 500) : ""

    if (customer_name.length < 2 || customer_name.length > 100) {
        throw new OrderError("Укажите имя получателя", 400)
    }

    const phoneDigits = phone.replace(/\D/g, "")
    const isPhoneValid = (phoneDigits.length === 11 && (phoneDigits[0] === "7" || phoneDigits[0] === "8")) || phoneDigits.length === 10
    if (!isPhoneValid) {
        throw new OrderError("Укажите корректный телефон", 400)
    }

    if (!DELIVERY_METHODS.includes(delivery_method)) {
        throw new OrderError("Выберите способ доставки", 400)
    }

    if (!PAYMENT_METHODS.includes(payment_method)) {
        throw new OrderError("Выберите способ оплаты", 400)
    }

    if (delivery_method === "courier" && (!city || !address)) {
        throw new OrderError("Укажите город и адрес доставки", 400)
    }

    if (city.length > 100 || address.length > 300) {
        throw new OrderError("Слишком длинный адрес доставки", 400)
    }

    return {
        customer_name,
        phone,
        delivery_method,
        payment_method,
        city: delivery_method === "courier" ? city : "",
        address: delivery_method === "courier" ? address : "",
        comment
    }
}

const getDeliveryCost = (deliveryMethod, itemsTotal) =>
    deliveryMethod === "courier" && itemsTotal < FREE_DELIVERY_FROM ? COURIER_COST : 0

// Позиции сразу для нескольких заказов: Map<order_id, items[]>
const getItemsByOrder = async (orderIds) => {
    const itemsRes = await query(
        "SELECT * FROM order_items WHERE order_id = ANY($1::int[]) ORDER BY id",
        [orderIds]
    )
    const itemsByOrder = new Map()
    for (const item of itemsRes.rows) {
        if (!itemsByOrder.has(item.order_id)) itemsByOrder.set(item.order_id, [])
        itemsByOrder.get(item.order_id).push(item)
    }
    return itemsByOrder
}

// История статусов сразу для нескольких заказов: Map<order_id, history[]>
const getHistoryByOrder = async (orderIds) => {
    const historyRes = await query(
        "SELECT * FROM order_status_history WHERE order_id = ANY($1::int[]) ORDER BY created_at ASC, id ASC",
        [orderIds]
    )
    const historyByOrder = new Map()
    for (const entry of historyRes.rows) {
        if (!historyByOrder.has(entry.order_id)) historyByOrder.set(entry.order_id, [])
        historyByOrder.get(entry.order_id).push(entry)
    }
    return historyByOrder
}

const insertStatusHistory = async (client, orderId, status, comment, actorId = null, actorName = "") => {
    const { rows } = await client.query(
        `INSERT INTO order_status_history (order_id, status, comment, changed_by, changed_by_name)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *`,
        [orderId, status, comment, actorId, actorName]
    )
    return rows[0]
}

// Оформление заказа из корзины пользователя
const createOrder = async (userId, checkoutData) => {
    const checkout = validateCheckout(checkoutData)
    const promoCode = normalizePromoCode(checkoutData?.promo_code)

    const userRes = await query("SELECT email, name FROM users WHERE id = $1", [userId])
    const user = userRes.rows[0] || null

    const formattedOrder = await withTransaction(async (client) => {
        const basketRes = await client.query("SELECT id FROM baskets WHERE user_id = $1", [userId])
        const basket = basketRes.rows[0]
        if (!basket) throw new OrderError("Корзина пуста", 400)

        // Блокируем строки товаров, чтобы остатки не изменились параллельным заказом
        const itemsRes = await client.query(
            `SELECT bi.product_id, bi.selected_count, p.title, p.price, p.discount, p.count
             FROM basket_items bi
             JOIN products p ON p.id = bi.product_id
             WHERE bi.basket_id = $1
             ORDER BY p.id
             FOR UPDATE OF p`,
            [basket.id]
        )
        const items = itemsRes.rows

        if (items.length === 0) throw new OrderError("Корзина пуста", 400)

        for (const item of items) {
            if (item.selected_count > item.count) {
                throw new OrderError(
                    `Недостаточно товара «${item.title}» на складе: доступно ${item.count}`,
                    409
                )
            }
        }

        const itemsTotal = items.reduce(
            (sum, item) => sum + calculateUnitPrice(item.price, item.discount) * item.selected_count,
            0
        )

        // Промокод проверяем под блокировкой строки, чтобы не превысить лимит использований
        let appliedPromo = null
        let promoDiscount = 0
        if (promoCode) {
            appliedPromo = await findPromoForUpdate(client, promoCode)
            assertPromoUsable(appliedPromo, itemsTotal)
            promoDiscount = calculatePromoDiscount(appliedPromo, itemsTotal)
        }

        // Доставка считается по сумме товаров до промокода, скидка уменьшает только товары
        const deliveryCost = getDeliveryCost(checkout.delivery_method, itemsTotal)
        const total = itemsTotal - promoDiscount + deliveryCost

        // Онлайн-заказ ждёт оплаты; при нулевой сумме (промокод 100%) считается оплаченным сразу
        const isOnline = checkout.payment_method === "online"
        const paymentStatus = isOnline ? (total === 0 ? "paid" : "pending") : "unpaid"
        const paidAt = isOnline && total === 0 ? new Date() : null

        const orderRes = await client.query(
            `INSERT INTO orders
                (user_id, status, total, customer_name, phone, delivery_method, delivery_cost,
                 city, address, payment_method, comment, promo_code, promo_discount,
                 payment_status, paid_at)
             VALUES ($1, 'new', $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
             RETURNING *`,
            [
                userId,
                total,
                checkout.customer_name,
                checkout.phone,
                checkout.delivery_method,
                deliveryCost,
                checkout.city,
                checkout.address,
                checkout.payment_method,
                checkout.comment,
                appliedPromo ? appliedPromo.code : "",
                promoDiscount,
                paymentStatus,
                paidAt
            ]
        )
        const order = orderRes.rows[0]

        const historyRow = await insertStatusHistory(
            client,
            order.id,
            "new",
            "Заказ оформлен",
            userId,
            checkout.customer_name
        )

        const createdItems = []
        for (const item of items) {
            await client.query(
                "UPDATE products SET count = count - $1, updated_at = now() WHERE id = $2",
                [item.selected_count, item.product_id]
            )
            const itemRes = await client.query(
                `INSERT INTO order_items (order_id, product_id, title, price, discount, quantity)
                 VALUES ($1, $2, $3, $4, $5, $6)
                 RETURNING *`,
                [order.id, item.product_id, item.title, item.price, item.discount, item.selected_count]
            )
            createdItems.push(itemRes.rows[0])
        }

        if (appliedPromo) {
            await client.query(
                "UPDATE promo_codes SET used_count = used_count + 1, updated_at = now() WHERE id = $1",
                [appliedPromo.id]
            )
        }

        // Для онлайн-оплаты создаём попытку платежа в той же транзакции
        let payment = null
        if (isOnline && total > 0) {
            payment = await ensurePaymentAttempt(client, order)
        }

        await client.query("DELETE FROM basket_items WHERE basket_id = $1", [basket.id])

        const formattedOrder = formatOrder(order, createdItems, [historyRow])
        if (isOnline) formattedOrder.payment = payment
        return formattedOrder
    })

    await sendOrderEmail("order_created", formattedOrder, user?.email)
    return formattedOrder
}

// Повторить заказ: добавляет товары из заказа в корзину с учётом текущих остатков
// и уже лежащих в корзине позиций. Удалённые и отсутствующие товары пропускаются.
const repeatOrder = async (userId, orderId) => {
    if (!Number.isInteger(orderId)) {
        throw new OrderError("Заказ не найден", 404)
    }

    let result

    await withTransaction(async (client) => {
        const orderRes = await client.query(
            "SELECT id FROM orders WHERE id = $1 AND user_id = $2",
            [orderId, userId]
        )
        if (!orderRes.rows[0]) throw new OrderError("Заказ не найден", 404)

        const basketRes = await client.query(
            `INSERT INTO baskets (user_id) VALUES ($1)
             ON CONFLICT (user_id) DO UPDATE SET user_id = EXCLUDED.user_id
             RETURNING id`,
            [userId]
        )
        const basketId = basketRes.rows[0].id

        const itemsRes = await client.query(
            `SELECT oi.product_id, oi.quantity, oi.title, p.count, p.title AS current_title
             FROM order_items oi
             LEFT JOIN products p ON p.id = oi.product_id
             WHERE oi.order_id = $1
             ORDER BY oi.id`,
            [orderId]
        )

        const existingRes = await client.query(
            "SELECT product_id, selected_count FROM basket_items WHERE basket_id = $1",
            [basketId]
        )
        const existing = new Map(existingRes.rows.map((row) => [row.product_id, row.selected_count]))

        const added = []
        const adjusted = []
        const skipped = []

        for (const item of itemsRes.rows) {
            const title = item.current_title || item.title

            if (!item.product_id || item.count === null) {
                skipped.push(title)
                continue
            }

            const inBasket = existing.get(item.product_id) || 0
            const available = item.count - inBasket
            if (available <= 0) {
                skipped.push(title)
                continue
            }

            const toAdd = Math.min(item.quantity, available)
            const newCount = inBasket + toAdd

            await client.query(
                `INSERT INTO basket_items (basket_id, product_id, selected_count)
                 VALUES ($1, $2, $3)
                 ON CONFLICT (basket_id, product_id)
                 DO UPDATE SET selected_count = EXCLUDED.selected_count`,
                [basketId, item.product_id, newCount]
            )
            existing.set(item.product_id, newCount)
            added.push(title)
            if (toAdd < item.quantity) adjusted.push(title)
        }

        result = { added, adjusted, skipped }
    })

    const basket = await getBasket({ userId })
    return { basket, ...result }
}

// Заказы пользователя (новые сверху)
const getOrders = async (userId) => {
    const ordersRes = await query(
        "SELECT * FROM orders WHERE user_id = $1 ORDER BY created_at DESC, id DESC",
        [userId]
    )
    if (ordersRes.rows.length === 0) return []

    const orderIds = ordersRes.rows.map((order) => order.id)
    const [itemsByOrder, historyByOrder] = await Promise.all([
        getItemsByOrder(orderIds),
        getHistoryByOrder(orderIds)
    ])
    return ordersRes.rows.map((order) => formatOrder(
        order,
        itemsByOrder.get(order.id) || [],
        historyByOrder.get(order.id) || []
    ))
}

// Один заказ со всеми деталями (для ответа после отмены покупателем)
const getOrderWithDetails = async (orderId) => {
    const orderRes = await query("SELECT * FROM orders WHERE id = $1", [orderId])
    const order = orderRes.rows[0]
    if (!order) return null

    const [itemsByOrder, historyByOrder] = await Promise.all([
        getItemsByOrder([order.id]),
        getHistoryByOrder([order.id])
    ])
    return formatOrder(order, itemsByOrder.get(order.id) || [], historyByOrder.get(order.id) || [])
}

// Все заказы для админки (новые сверху), с именем и логином покупателя
const getAllOrders = async () => {
    const ordersRes = await query(
        `SELECT o.*, u.name AS user_name, u.login AS user_login
         FROM orders o
         LEFT JOIN users u ON u.id = o.user_id
         ORDER BY o.created_at DESC, o.id DESC`
    )
    if (ordersRes.rows.length === 0) return []

    const orderIds = ordersRes.rows.map((order) => order.id)
    const [itemsByOrder, historyByOrder] = await Promise.all([
        getItemsByOrder(orderIds),
        getHistoryByOrder(orderIds)
    ])
    return ordersRes.rows.map((order) => formatOrder(
        order,
        itemsByOrder.get(order.id) || [],
        historyByOrder.get(order.id) || []
    ))
}

// Общая отмена заказа: возврат товаров на склад, промокода и оплаты, смена статуса и запись в историю
const applyOrderCancellation = async (client, order, { actorId = null, actorName = "", comment = "Заказ отменён" } = {}) => {
    const itemsRes = await client.query(
        `SELECT product_id, quantity
         FROM order_items
         WHERE order_id = $1 AND product_id IS NOT NULL
         ORDER BY product_id`,
        [order.id]
    )
    for (const item of itemsRes.rows) {
        await client.query(
            "UPDATE products SET count = count + $1, updated_at = now() WHERE id = $2",
            [item.quantity, item.product_id]
        )
    }

    // Отмена возвращает использование промокода (если сам промокод ещё существует)
    if (order.promo_code) {
        await client.query(
            "UPDATE promo_codes SET used_count = used_count - 1, updated_at = now() WHERE code = $1 AND used_count > 0",
            [order.promo_code]
        )
    }

    // Оплаченный онлайн-заказ — возврат платежа (для ЮKassa — через её API);
    // неоплаченная попытка закрывается, платёж ЮKassa отменяется
    await refundOrderPayment(client, order)

    await client.query("UPDATE orders SET status = 'cancelled' WHERE id = $1", [order.id])
    await insertStatusHistory(client, order.id, "cancelled", comment, actorId, actorName)
}

const ADMIN_STATUS_COMMENTS = {
    new: "Статус изменён на «Новый»",
    processing: "Заказ взят в обработку",
    done: "Заказ выполнен"
}

// E-mail получателя заказа (у заказа может не быть пользователя или e-mail)
const getOrderRecipient = async (order) => {
    const userId = order?.user_id ?? order?.user
    if (!userId) return null
    const { rows } = await query("SELECT email, name FROM users WHERE id = $1", [userId])
    return rows[0] || null
}

// Смена статуса заказа администратором. Отмена возвращает товары на склад;
// статус отменённого заказа менять нельзя. Каждое изменение пишется в историю.
const updateOrderStatus = async (orderId, status, actor = null) => {
    if (!ORDER_STATUSES.includes(status)) {
        throw new OrderError("Недопустимый статус заказа", 400)
    }

    const id = Number(orderId)
    if (!Number.isInteger(id)) {
        throw new OrderError("Заказ не найден", 404)
    }

    const actorId = actor?._id ?? null
    const actorName = actor?.name || "Администратор"
    let statusChanged = false

    await withTransaction(async (client) => {
        const orderRes = await client.query("SELECT * FROM orders WHERE id = $1 FOR UPDATE", [id])
        const order = orderRes.rows[0]

        if (!order) throw new OrderError("Заказ не найден", 404)
        if (order.status === status) return

        if (order.status === "cancelled") {
            throw new OrderError("Нельзя изменить статус отменённого заказа", 409)
        }

        if (status === "cancelled") {
            await applyOrderCancellation(client, order, {
                actorId,
                actorName,
                comment: "Заказ отменён магазином"
            })
            statusChanged = true
            return
        }

        await client.query("UPDATE orders SET status = $1 WHERE id = $2", [status, id])
        await insertStatusHistory(
            client,
            id,
            status,
            ADMIN_STATUS_COMMENTS[status] || "Статус заказа изменён",
            actorId,
            actorName
        )
        statusChanged = true
    })

    const emailKey = ORDER_STATUS_EMAIL_KEYS[status]
    if (statusChanged && emailKey) {
        const fullOrder = await getOrderWithDetails(id)
        const recipient = await getOrderRecipient(fullOrder)
        await sendOrderEmail(emailKey, fullOrder, recipient?.email)
    }

    return await getAllOrders()
}

// Отмена заказа покупателем: только свой заказ в статусе «Новый» или «В обработке»
const cancelOrderByUser = async (user, orderId, data = {}) => {
    if (!Number.isInteger(orderId)) {
        throw new OrderError("Заказ не найден", 404)
    }

    const reason = typeof data?.reason === "string" ? data.reason.trim().slice(0, 200) : ""
    const comment = reason ? `Отменён покупателем: ${reason}` : "Заказ отменён покупателем"

    await withTransaction(async (client) => {
        const orderRes = await client.query(
            "SELECT * FROM orders WHERE id = $1 AND user_id = $2 FOR UPDATE",
            [orderId, user._id]
        )
        const order = orderRes.rows[0]
        if (!order) throw new OrderError("Заказ не найден", 404)
        if (order.status === "cancelled") throw new OrderError("Заказ уже отменён", 409)
        if (order.status === "done") throw new OrderError("Выполненный заказ нельзя отменить", 409)

        await applyOrderCancellation(client, order, {
            actorId: user._id,
            actorName: user.name || order.customer_name || "",
            comment
        })
    })

    const order = await getOrderWithDetails(orderId)
    const recipient = await getOrderRecipient(order)
    await sendOrderEmail("order_cancelled", order, recipient?.email || user.email)
    return order
}

module.exports = {
    createOrder,
    getOrders,
    getAllOrders,
    updateOrderStatus,
    cancelOrderByUser,
    repeatOrder,
    OrderError
}
