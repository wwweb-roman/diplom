const crypto = require("crypto")
const { query, withTransaction } = require("../db")

class PaymentError extends Error {
    constructor(message, status) {
        super(message)
        this.status = status
    }
}

// Тестовые карты эмулятора шлюза: успех и отказ банка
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
    card_last4: row.card_last4 || null,
    failure_reason: row.failure_reason || "",
    createdAt: row.created_at,
    paidAt: row.paid_at || null
})

const generateProviderPaymentId = () => `mock_${crypto.randomUUID().replace(/-/g, "")}`

// Создаёт новую попытку оплаты (вызывается внутри транзакции заказа или ensurePaymentAttempt)
const insertPaymentAttempt = async (client, orderId, amount) => {
    const { rows } = await client.query(
        `INSERT INTO payments (order_id, amount, provider, provider_payment_id)
         VALUES ($1, $2, 'mock', $3)
         RETURNING *`,
        [orderId, amount, generateProviderPaymentId()]
    )
    return mapPayment(rows[0])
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

// Данные платежа для страницы оплаты: владелец или администратор
const getPayment = async (user, paymentId) => {
    if (!Number.isInteger(paymentId)) {
        throw new PaymentError("Платёж не найден", 404)
    }

    const { rows } = await query(
        `SELECT p.*, o.user_id, o.status AS order_status, o.payment_status AS order_payment_status
         FROM payments p
         JOIN orders o ON o.id = p.order_id
         WHERE p.id = $1`,
        [paymentId]
    )
    const row = rows[0]
    if (!row) throw new PaymentError("Платёж не найден", 404)

    if (row.user_id !== user._id && Number(user.role) !== 0) {
        throw new PaymentError("Access denied", 403)
    }

    return {
        ...mapPayment(row),
        order_status: row.order_status,
        order_payment_status: row.order_payment_status
    }
}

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

// Применяет результат оплаты к платежу и заказу идемпотентно:
// повторный вызов для уже завершённого платежа ничего не меняет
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

// --- Webhook «платёжного провайдера» с проверкой HMAC-подписи ---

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

// Уведомление провайдера: { provider_payment_id, status: 'succeeded'|'failed', card_last4?, reason? }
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
    handleWebhook,
    buildWebhookSignature,
    mapPayment,
    PaymentError,
    TEST_CARDS
}
