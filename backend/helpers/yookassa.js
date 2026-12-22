const crypto = require("crypto")

// Минимальный клиент API ЮKassa (https://yookassa.ru/developers/api):
// Basic-авторизация shopId:secretKey и заголовок Idempotence-Key для POST-запросов.
// Если YOOKASSA_SHOP_ID и YOOKASSA_SECRET_KEY не заданы, магазин работает на встроенном эмуляторе.

const getYooKassaConfig = () => {
    const shopId = process.env.YOOKASSA_SHOP_ID || ""
    const secretKey = process.env.YOOKASSA_SECRET_KEY || ""
    return {
        shopId,
        secretKey,
        apiUrl: (process.env.YOOKASSA_API_URL || "https://api.yookassa.ru/v3").replace(/\/+$/, ""),
        clientUrl: (process.env.CLIENT_URL || "http://localhost:5173").replace(/\/+$/, "")
    }
}

const isYooKassaEnabled = () => {
    const { shopId, secretKey } = getYooKassaConfig()
    return Boolean(shopId && secretKey)
}

class YooKassaError extends Error {
    constructor(message, status) {
        super(message)
        this.name = "YooKassaError"
        this.status = status
    }
}

// Суммы в магазине хранятся в целых рублях, ЮKassa ждёт строку с копейками: "2580.00"
const toYooKassaAmount = (amount) => Number(amount).toFixed(2)

const request = async (method, urlPath, body, idempotenceKey) => {
    const { shopId, secretKey, apiUrl } = getYooKassaConfig()

    const headers = {
        Authorization: `Basic ${Buffer.from(`${shopId}:${secretKey}`).toString("base64")}`,
        Accept: "application/json"
    }
    if (body !== undefined) headers["Content-Type"] = "application/json"
    if (idempotenceKey) headers["Idempotence-Key"] = idempotenceKey

    let response
    try {
        response = await fetch(`${apiUrl}${urlPath}`, {
            method,
            headers,
            body: body !== undefined ? JSON.stringify(body) : undefined,
            signal: AbortSignal.timeout(Number(process.env.YOOKASSA_TIMEOUT_MS) || 15000)
        })
    } catch {
        throw new YooKassaError("YooKassa API is unavailable", 503)
    }

    const text = await response.text()
    let json = null
    try {
        json = JSON.parse(text)
    } catch {
        json = null
    }

    if (!response.ok) {
        const description = json?.description || json?.code || `YooKassa API error ${response.status}`
        throw new YooKassaError(description, response.status)
    }

    return json
}

// Создание платежа с подтверждением редиректом на защищённую форму ЮKassa
const createPayment = async ({ amount, orderId, returnUrl, description, idempotenceKey }) => {
    return await request("POST", "/payments", {
        amount: { value: toYooKassaAmount(amount), currency: "RUB" },
        capture: true,
        confirmation: { type: "redirect", return_url: returnUrl },
        description: description || `Оплата заказа №${orderId}`,
        metadata: { order_id: String(orderId) }
    }, idempotenceKey || crypto.randomUUID())
}

const getPayment = async (providerPaymentId) =>
    await request("GET", `/payments/${encodeURIComponent(providerPaymentId)}`)

const cancelPayment = async (providerPaymentId, idempotenceKey) =>
    await request(
        "POST",
        `/payments/${encodeURIComponent(providerPaymentId)}/cancel`,
        undefined,
        idempotenceKey || crypto.randomUUID()
    )

const createRefund = async ({ paymentId, amount, idempotenceKey }) => {
    return await request("POST", "/refunds", {
        payment_id: paymentId,
        amount: { value: toYooKassaAmount(amount), currency: "RUB" }
    }, idempotenceKey || crypto.randomUUID())
}

module.exports = {
    getYooKassaConfig,
    isYooKassaEnabled,
    toYooKassaAmount,
    createPayment,
    getPayment,
    cancelPayment,
    createRefund,
    YooKassaError
}
