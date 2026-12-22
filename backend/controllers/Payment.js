const crypto = require("crypto")
const { query, withTransaction } = require("../db")
const yookassa = require("../helpers/yookassa")

class PaymentError extends Error {
    constructor(message, status) {
        super(message)
        this.status = status
    }
}

// Тестовые карты встроенного эмулятора шлюза: успех и отказ банка
const TEST_CARDS = {
    "4242424242424242": { outcome: "succeeded" },
    "4000000000000002": { outcome: "failed", reason: "Банк отклонил операцию" }
}

const UNKNOWN_CARD_MESSAGE =
    "Неизвестная тестовая карта. Используйте 4242 4242 4242 4242 или 4000 0000 0000 0002"

const mapPayment = (row) => ({
    _id: row.id,
    order: row.order_id,
    amount: row.amount,
    status: row.status,
    provider: row.provider,
    provider_payment_id: row.provider_payment_id,
    confirmation_url: row.confirmation_url || "",
    card_last4: row.card_last4 || null,
    failure_reason: row.failure_reason || "",
    createdAt: row.created_at,
    paidAt: row.paid_at || null
})

const generateProviderPaymentId = () => `mock_${crypto.randomUUID().replace(/-/g, "")}`

// Создаёт новую попытку оплаты (вызывается внутри транзакции заказа или ensurePaymentAttempt).
// Без ключей ЮKassa используется эмулятор, с ключами — реальное API ЮKassa.
const insertPaymentAttempt = async (client, orderId, amount) => {
    if (!yookassa.isYooKassaEnabled()) {
        const { rows } = await client.query(
            `INSERT INTO payments (order_id, amount, provider, provider_payment_id)
             VALUES ($1, $2, 'mock', $3)
             RETURNING *`,
            [orderId, amount, generateProviderPaymentId()]
        )
        return mapPayment(rows[0])
    }

    // Сначала создаём строку, чтобы знать локальный id для return_url, затем привязываем платёж ЮKassa
    const tempProviderId = `pending_${crypto.randomUUID().replace(/-/g, "")}`
    const inserted = await client.query(
        `INSERT INTO payments (order_id, amount, provider, provider_payment_id)
         VALUES ($1, $2, 'yookassa', $3)
         RETURNING *`,
        [orderId, amount, tempProviderId]
    )
    const localId = inserted.rows[0].id
    const { clientUrl } = yookassa.getYooKassaConfig()

    let remote
    try {
        remote = await yookassa.createPayment({
            amount,
            orderId,
            returnUrl: `${clientUrl}/pay/${localId}`,
            description: `Оплата заказа №${orderId}`,
            idempotenceKey: `order-${orderId}-payment-${localId}`
        })
    } catch {
        throw new PaymentError("Платёжный сервис ЮKassa временно недоступен. Попробуйте позже", 502)
    }

    if (!remote || !remote.id || !remote.confirmation?.confirmation_url) {
        throw new PaymentError("Платёжный сервис ЮKassa вернул некорректный ответ", 502)
    }

    const updated = await client.query(
        `UPDATE payments
         SET provider_payment_id = $2, confirmation_url = $3, updated_at = now()
         WHERE id = $1
         RETURNING *`,
        [localId, remote.id, remote.confirmation.confirmation_url]
    )
    return mapPayment(updated.rows[0])
}

// Возвращает незавершённую попытку, если она уже есть, иначе создаёт новую
const ensurePaymentAttempt = async (client, order) => {
    if (order.payment_method !== "online") {
        throw new PaymentError("Заказ не предполагает онлайн-оплату", 400)
    }
    if (order.status === "cancelled") {
        throw new PaymentError("Заказ отменён", 409)
    }
    if (order.payment_status === "paid") {
        throw new PaymentError("Заказ уже оплачен", 409)
    }
    if (order.payment_status === "refunded") {
        throw new PaymentError("Заказ возвращён", 409)
    }

    const existing = await client.query(
        "SELECT * FROM payments WHERE order_id = $1 AND status = 'pending' ORDER BY id DESC LIMIT 1",
        [order.id]
    )
    if (existing.rows[0]) return mapPayment(existing.rows[0])

    return await insertPaymentAttempt(client, order.id, order.total)
}

// Создание/возврат попытки оплаты для заказа владельца (кнопка «Оплатить» / «Повторить»)
const createPaymentAttempt = async (userId, orderId) => {
    if (!Number.isInteger(orderId)) {
        throw new PaymentError("Заказ не найден", 404)
    }

    return withTransaction(async (client) => {
        const orderRes = await client.query(
            "SELECT * FROM orders WHERE id = $1 AND user_id = $2 FOR UPDATE",
            [orderId, userId]
        )
        const order = orderRes.rows[0]
        if (!order) throw new PaymentError("Заказ не найден", 404)

        return await ensurePaymentAttempt(client, order)
    })
}

// --- Применение результата оплаты (общее для эмулятора, ЮKassa и webhook) ---

const applyPaymentResult = async (paymentId, result) => {
    return withTransaction(async (client) => {
        const paymentRes = await client.query("SELECT * FROM payments WHERE id = $1 FOR UPDATE", [paymentId])
        const payment = paymentRes.rows[0]
        if (!payment) throw new PaymentError("Платёж не найден", 404)

        if (payment.status !== "pending") {
            return mapPayment(payment)
        }

        const orderRes = await client.query("SELECT * FROM orders WHERE id = $1 FOR UPDATE", [payment.order_id])
        const order = orderRes.rows[0]

        // Заказ успели отменить до подтверждения оплаты — платёж не принимаем
        if (!order || order.status === "cancelled") {
            const { rows } = await client.query(
                `UPDATE payments
                 SET status = 'failed', failure_reason = 'Заказ отменён', updated_at = now()
                 WHERE id = $1
                 RETURNING *`,
                [paymentId]
            )
            return mapPayment(rows[0])
        }

        if (result.status === "succeeded") {
            const { rows } = await client.query(
                `UPDATE payments
                 SET status = 'succeeded', card_last4 = $2, failure_reason = '',
                     paid_at = now(), updated_at = now()
                 WHERE id = $1
                 RETURNING *`,
                [paymentId, result.card_last4 || null]
            )
            await client.query(
                `UPDATE orders
                 SET payment_status = 'paid', paid_at = now()
                 WHERE id = $1 AND payment_status <> 'paid'`,
                [order.id]
            )
            return mapPayment(rows[0])
        }

        const { rows } = await client.query(
            `UPDATE payments
             SET status = 'failed', card_last4 = $2, failure_reason = $3, updated_at = now()
             WHERE id = $1
             RETURNING *`,
            [paymentId, result.card_last4 || null, result.failure_reason || "Платёж отклонён"]
        )
        return mapPayment(rows[0])
    })
}

// --- ЮKassa: синхронизация статуса и webhook ---

const mapYooKassaFailureReason = (remote) => {
    const reason = remote?.cancellation_details?.reason
    const reasons = {
        insufficient_funds: "Недостаточно средств на карте",
        expired_on_confirmation: "Время на оплату истекло",
        canceled_by_user: "Платёж отменён пользователем",
        expired_on_capture: "Время на подтверждение платежа истекло",
        "3ds_failed": "Не пройдена проверка 3-D Secure",
        fraud_suspected: "Платёж отклонён банком",
        permission_denied: "Банк отклонил операцию"
    }
    return reasons[reason] || "Банк отклонил платёж"
}

// Приводит локальный платёж к статусу из объекта платежа ЮKassa
const applyStatusFromRemote = async (paymentRow, remote) => {
    const last4 = remote?.payment_method?.card?.last4 || null

    if (remote.status === "succeeded") {
        return await applyPaymentResult(paymentRow.id, { status: "succeeded", card_last4: last4 })
    }
    if (remote.status === "canceled") {
        return await applyPaymentResult(paymentRow.id, {
            status: "failed",
            card_last4: last4,
            failure_reason: mapYooKassaFailureReason(remote)
        })
    }

    // pending / waiting_for_capture — платёж ещё не завершён
    if (!paymentRow.confirmation_url && remote?.confirmation?.confirmation_url) {
        const { rows } = await query(
            "UPDATE payments SET confirmation_url = $2, updated_at = now() WHERE id = $1 RETURNING *",
            [paymentRow.id, remote.confirmation.confirmation_url]
        )
        return mapPayment(rows[0])
    }
    return mapPayment(paymentRow)
}

// Запрашивает актуальный статус платежа в ЮKassa (best-effort: при сбое оставляем локальный статус)
const syncYooKassaPayment = async (paymentRow) => {
    if (paymentRow.provider !== "yookassa" || paymentRow.status !== "pending") {
        return mapPayment(paymentRow)
    }
    try {
        const remote = await yookassa.getPayment(paymentRow.provider_payment_id)
        return await applyStatusFromRemote(paymentRow, remote)
    } catch {
        return mapPayment(paymentRow)
    }
}

// Данные платежа для страницы оплаты: владелец или администратор.
// Для незавершённого платежа ЮKassa статус подтягивается из API (на случай, если webhook не дошёл).
const getPayment = async (user, paymentId) => {
    if (!Number.isInteger(paymentId)) {
        throw new PaymentError("Платёж не найден", 404)
    }

    const firstRes = await query(
        `SELECT p.*, o.user_id
         FROM payments p
         JOIN orders o ON o.id = p.order_id
         WHERE p.id = $1`,
        [paymentId]
    )
    let row = firstRes.rows[0]
    if (!row) throw new PaymentError("Платёж не найден", 404)

    if (row.user_id !== user._id && Number(user.role) !== 0) {
        throw new PaymentError("Access denied", 403)
    }

    let mapped = mapPayment(row)
    if (row.provider === "yookassa" && row.status === "pending") {
        mapped = await syncYooKassaPayment(row)
        const refreshed = await query("SELECT * FROM payments WHERE id = $1", [paymentId])
        row = refreshed.rows[0]
    }

    const orderRes = await query("SELECT status, payment_status FROM orders WHERE id = $1", [row.order_id])
    const order = orderRes.rows[0]

    return {
        ...mapped,
        order_status: order?.status || null,
        order_payment_status: order?.payment_status || null
    }
}

// Webhook ЮKassa: подпись не используется, подлинность подтверждаем запросом платежа к API
const handleYooKassaWebhook = async (payload) => {
    if (!yookassa.isYooKassaEnabled()) {
        throw new PaymentError("ЮKassa не настроена", 503)
    }
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        throw new PaymentError("Некорректные данные уведомления", 400)
    }

    // Уведомления о возвратах не меняют статус платежа — подтверждаем получение
    if (typeof payload.event === "string" && !payload.event.startsWith("payment.")) {
        return { ignored: true }
    }

    const providerPaymentId = payload.object?.id
    if (typeof providerPaymentId !== "string" || !providerPaymentId) {
        throw new PaymentError("Некорректные данные уведомления", 400)
    }

    const { rows } = await query("SELECT * FROM payments WHERE provider_payment_id = $1", [providerPaymentId])
    const paymentRow = rows[0]
    if (!paymentRow) throw new PaymentError("Платёж не найден", 404)

    let remote
    try {
        remote = await yookassa.getPayment(providerPaymentId)
    } catch {
        throw new PaymentError("Не удалось проверить платёж в ЮKassa", 502)
    }

    if (!remote || remote.id !== providerPaymentId) {
        throw new PaymentError("Некорректные данные уведомления", 400)
    }
    const remoteOrderId = remote.metadata?.order_id
    if (remoteOrderId !== undefined && remoteOrderId !== null && String(remoteOrderId) !== String(paymentRow.order_id)) {
        throw new PaymentError("Некорректные данные уведомления", 400)
    }

    return await applyStatusFromRemote(paymentRow, remote)
}

// Возврат при отмене заказа: для ЮKassa — запрос возврата в API, затем локальные статусы
const refundOrderPayment = async (client, order) => {
    if (order.payment_status === "paid") {
        const paymentsRes = await client.query(
            "SELECT * FROM payments WHERE order_id = $1 AND status = 'succeeded' ORDER BY id DESC LIMIT 1",
            [order.id]
        )
        const payment = paymentsRes.rows[0]

        if (payment && payment.provider === "yookassa") {
            try {
                await yookassa.createRefund({
                    paymentId: payment.provider_payment_id,
                    amount: payment.amount,
                    idempotenceKey: `refund-order-${order.id}-payment-${payment.id}`
                })
            } catch {
                throw new PaymentError("Не удалось оформить возврат в ЮKassa. Попробуйте позже", 502)
            }
        }

        await client.query(
            "UPDATE payments SET status = 'refunded', updated_at = now() WHERE order_id = $1 AND status = 'succeeded'",
            [order.id]
        )
        await client.query(
            "UPDATE orders SET payment_status = $1 WHERE id = $2",
            [order.total > 0 ? "refunded" : "unpaid", order.id]
        )
        return
    }

    if (order.payment_status === "pending") {
        const pendingRes = await client.query(
            "SELECT * FROM payments WHERE order_id = $1 AND status = 'pending'",
            [order.id]
        )
        // Незавершённые платежи ЮKassa отменяем и на стороне провайдера (best-effort)
        for (const payment of pendingRes.rows) {
            if (payment.provider === "yookassa" && !payment.provider_payment_id.startsWith("pending_")) {
                try {
                    await yookassa.cancelPayment(
                        payment.provider_payment_id,
                        `cancel-order-${order.id}-payment-${payment.id}`
                    )
                } catch {
                    // если платёж уже нельзя отменить (например, успели оплатить), статус уточнится в webhook
                }
            }
        }
        await client.query(
            `UPDATE payments
             SET status = 'failed', failure_reason = 'Заказ отменён', updated_at = now()
             WHERE order_id = $1 AND status = 'pending'`,
            [order.id]
        )
        await client.query("UPDATE orders SET payment_status = 'unpaid' WHERE id = $1", [order.id])
    }
}

// --- Встроенный эмулятор шлюза (без ключей ЮKassa) ---

const luhnCheck = (digits) => {
    let sum = 0
    let shouldDouble = false
    for (let i = digits.length - 1; i >= 0; i -= 1) {
        let digit = Number(digits[i])
        if (shouldDouble) {
            digit *= 2
            if (digit > 9) digit -= 9
        }
        sum += digit
        shouldDouble = !shouldDouble
    }
    return sum % 10 === 0
}

const normalizeCardNumber = (value) => (typeof value === "string" ? value.replace(/[\s-]/g, "") : "")

const validateCardData = (data = {}) => {
    const cardNumber = normalizeCardNumber(data.card_number)
    if (!cardNumber) throw new PaymentError("Введите номер карты", 400)
    if (!/^\d{16}$/.test(cardNumber) || !luhnCheck(cardNumber)) {
        throw new PaymentError("Неверный номер карты", 400)
    }

    const expiry = typeof data.expiry === "string" ? data.expiry.trim() : ""
    if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(expiry)) {
        throw new PaymentError("Введите срок действия в формате ММ/ГГ", 400)
    }
    const [month, year] = expiry.split("/").map(Number)
    const now = new Date()
    const currentYear = now.getFullYear() % 100
    const currentMonth = now.getMonth() + 1
    if (year < currentYear || (year === currentYear && month < currentMonth)) {
        throw new PaymentError("Срок действия карты истёк", 400)
    }

    const cvc = typeof data.cvc === "string" ? data.cvc.trim() : ""
    if (!cvc) throw new PaymentError("Введите CVC", 400)
    if (!/^\d{3}$/.test(cvc)) throw new PaymentError("CVC должен состоять из 3 цифр", 400)

    const testCard = TEST_CARDS[cardNumber]
    if (!testCard) throw new PaymentError(UNKNOWN_CARD_MESSAGE, 400)

    return { outcome: testCard.outcome, reason: testCard.reason || "", cardLast4: cardNumber.slice(-4) }
}

// Оплата тестовой картой через эмулятор шлюза (аналог платёжной формы провайдера)
const payWithTestCard = async (user, paymentId, cardData) => {
    if (!Number.isInteger(paymentId)) {
        throw new PaymentError("Платёж не найден", 404)
    }

    const { rows } = await query(
        `SELECT p.*, o.user_id, o.status AS order_status
         FROM payments p
         JOIN orders o ON o.id = p.order_id
         WHERE p.id = $1`,
        [paymentId]
    )
    const payment = rows[0]
    if (!payment) throw new PaymentError("Платёж не найден", 404)
    if (payment.user_id !== user._id) throw new PaymentError("Access denied", 403)

    if (payment.provider !== "mock") {
        throw new PaymentError("Оплата этого заказа проходит через ЮKassa — используйте платёжную страницу провайдера", 400)
    }

    if (payment.status === "succeeded") throw new PaymentError("Платёж уже оплачен", 409)
    if (payment.status === "refunded") throw new PaymentError("Платёж возвращён", 409)
    if (payment.status === "failed") {
        throw new PaymentError("Платёж не прошёл. Создайте новую попытку оплаты", 409)
    }
    if (payment.order_status === "cancelled") throw new PaymentError("Заказ отменён", 409)

    const card = validateCardData(cardData)

    return await applyPaymentResult(payment.id, {
        status: card.outcome,
        card_last4: card.cardLast4,
        failure_reason: card.outcome === "failed" ? card.reason : ""
    })
}

// --- Webhook встроенного эмулятора с HMAC-подписью ---

const getWebhookSecret = () => process.env.PAYMENT_WEBHOOK_SECRET || "mock-webhook-secret"

const buildWebhookSignature = (payload = {}) => {
    const data = [
        payload.provider_payment_id || "",
        payload.status || "",
        payload.card_last4 || "",
        payload.reason || ""
    ].join(":")
    return `sha256=${crypto.createHmac("sha256", getWebhookSecret()).update(data).digest("hex")}`
}

const isSignatureValid = (payload, signature) => {
    if (typeof signature !== "string") return false
    const expected = Buffer.from(buildWebhookSignature(payload))
    const actual = Buffer.from(signature)
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual)
}

// Уведомление эмулятора: { provider_payment_id, status: 'succeeded'|'failed', card_last4?, reason? }
const handleWebhook = async (payload, signature) => {
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        throw new PaymentError("Некорректные данные вебхука", 400)
    }
    if (!isSignatureValid(payload, signature)) {
        throw new PaymentError("Invalid signature", 401)
    }

    const { provider_payment_id: providerPaymentId, status, card_last4: cardLast4, reason } = payload
    if (typeof providerPaymentId !== "string" || !providerPaymentId || !["succeeded", "failed"].includes(status)) {
        throw new PaymentError("Некорректные данные вебхука", 400)
    }
    if (cardLast4 !== undefined && cardLast4 !== null && !/^\d{4}$/.test(String(cardLast4))) {
        throw new PaymentError("Некорректные данные вебхука", 400)
    }

    const { rows } = await query("SELECT id FROM payments WHERE provider_payment_id = $1", [providerPaymentId])
    if (!rows[0]) throw new PaymentError("Платёж не найден", 404)

    return await applyPaymentResult(rows[0].id, {
        status,
        card_last4: cardLast4 ? String(cardLast4) : null,
        failure_reason: typeof reason === "string" ? reason : ""
    })
}

module.exports = {
    createPaymentAttempt,
    insertPaymentAttempt,
    ensurePaymentAttempt,
    getPayment,
    payWithTestCard,
    applyPaymentResult,
    applyStatusFromRemote,
    syncYooKassaPayment,
    handleYooKassaWebhook,
    refundOrderPayment,
    handleWebhook,
    buildWebhookSignature,
    mapPayment,
    PaymentError,
    TEST_CARDS
}
