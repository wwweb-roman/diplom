const assert = require("node:assert/strict")

// Проверяет, что ответ — ошибка с ожидаемым статусом и текстом (строкой или регуляркой)
const expectError = (res, status, message) => {
    assert.equal(res.status, status, `expected HTTP ${status}, got ${res.status}: ${JSON.stringify(res.json).slice(0, 200)}`)
    assert.ok(res.json.error, `expected error text, got ${JSON.stringify(res.json).slice(0, 200)}`)
    if (message instanceof RegExp) {
        assert.match(res.json.error, message)
    } else if (message !== undefined) {
        assert.equal(res.json.error, message)
    }
    assert.equal(res.json.data ?? null, null, "error response must not contain data")
}

const expectOk = (res, status = 200) => {
    assert.equal(res.status, status, `expected HTTP ${status}, got ${res.status}: ${JSON.stringify(res.json).slice(0, 200)}`)
    assert.equal(res.json.error, null, `unexpected error: ${res.json.error}`)
    return res.json.data
}

// Данные для оформления заказа: самовывоз, оплата картой
const checkoutData = (overrides = {}) => ({
    customer_name: "Иван Петров",
    phone: "+7 900 123-45-67",
    delivery_method: "pickup",
    city: "",
    address: "",
    payment_method: "card",
    comment: "",
    ...overrides
})

// Количество товара в корзине по части названия
const qtyByTitle = (basket, titlePart) => {
    const item = (basket.products || []).find((entry) => entry.product.title.includes(titlePart))
    return item ? item.selected_count : 0
}

module.exports = { expectError, expectOk, checkoutData, qtyByTitle }
