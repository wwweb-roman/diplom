const { query, withTransaction } = require("../db")

const ORDER_STATUSES = ["new", "processing", "done", "cancelled"]

class OrderError extends Error {
    constructor(message, status) {
        super(message)
        this.status = status
    }
}

// Та же формула, что и на витрине: цена со скидкой, округление вниз
const calculateUnitPrice = (price, discount) => Math.floor((price / 100) * (100 - discount))

const formatOrder = (order, items) => ({
    _id: order.id,
    user: order.user_id,
    user_name: order.user_name ?? null,
    user_login: order.user_login ?? null,
    status: order.status,
    total: order.total,
    createdAt: order.created_at,
    items: items.map((item) => ({
        _id: item.id,
        product_id: item.product_id,
        title: item.title,
        price: item.price,
        discount: item.discount,
        quantity: item.quantity,
        total: calculateUnitPrice(item.price, item.discount) * item.quantity
    }))
})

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

// Оформление заказа из корзины пользователя
const createOrder = async (userId) => {
    return withTransaction(async (client) => {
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

        const total = items.reduce(
            (sum, item) => sum + calculateUnitPrice(item.price, item.discount) * item.selected_count,
            0
        )

        const orderRes = await client.query(
            "INSERT INTO orders (user_id, status, total) VALUES ($1, 'new', $2) RETURNING *",
            [userId, total]
        )
        const order = orderRes.rows[0]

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

        await client.query("DELETE FROM basket_items WHERE basket_id = $1", [basket.id])

        return formatOrder(order, createdItems)
    })
}

// Заказы пользователя (новые сверху)
const getOrders = async (userId) => {
    const ordersRes = await query(
        "SELECT * FROM orders WHERE user_id = $1 ORDER BY created_at DESC, id DESC",
        [userId]
    )
    if (ordersRes.rows.length === 0) return []

    const itemsByOrder = await getItemsByOrder(ordersRes.rows.map((order) => order.id))
    return ordersRes.rows.map((order) => formatOrder(order, itemsByOrder.get(order.id) || []))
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

    const itemsByOrder = await getItemsByOrder(ordersRes.rows.map((order) => order.id))
    return ordersRes.rows.map((order) => formatOrder(order, itemsByOrder.get(order.id) || []))
}

// Смена статуса заказа. Отмена возвращает товары на склад; статус отменённого заказа менять нельзя.
const updateOrderStatus = async (orderId, status) => {
    if (!ORDER_STATUSES.includes(status)) {
        throw new OrderError("Недопустимый статус заказа", 400)
    }

    const id = Number(orderId)
    if (!Number.isInteger(id)) {
        throw new OrderError("Заказ не найден", 404)
    }

    await withTransaction(async (client) => {
        const orderRes = await client.query("SELECT * FROM orders WHERE id = $1 FOR UPDATE", [id])
        const order = orderRes.rows[0]

        if (!order) throw new OrderError("Заказ не найден", 404)
        if (order.status === status) return

        if (order.status === "cancelled") {
            throw new OrderError("Нельзя изменить статус отменённого заказа", 409)
        }

        if (status === "cancelled") {
            const itemsRes = await client.query(
                `SELECT product_id, quantity
                 FROM order_items
                 WHERE order_id = $1 AND product_id IS NOT NULL
                 ORDER BY product_id`,
                [id]
            )
            for (const item of itemsRes.rows) {
                await client.query(
                    "UPDATE products SET count = count + $1, updated_at = now() WHERE id = $2",
                    [item.quantity, item.product_id]
                )
            }
        }

        await client.query("UPDATE orders SET status = $1 WHERE id = $2", [status, id])
    })

    return await getAllOrders()
}

module.exports = { createOrder, getOrders, getAllOrders, updateOrderStatus, OrderError }
