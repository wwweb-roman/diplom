const { describe, test, before, after } = require("node:test")
const assert = require("node:assert/strict")
const { startTestServer } = require("./helpers/server")
const { buildWebhookSignature } = require("../controllers/Payment")
const { createClient } = require("./helpers/client")
const { expectError, expectOk, checkoutData } = require("./helpers/assert")

let app
let guest

const SUCCESS_CARD = { card_number: "4242 4242 4242 4242", expiry: "12/39", cvc: "123" }
const DECLINE_CARD = { card_number: "4000 0000 0000 0002", expiry: "12/39", cvc: "123" }

before(async () => {
    app = await startTestServer()
    guest = createClient(app.baseUrl)
})

after(async () => {
    await app.close()
})

describe("online payment: attempts, test cards, refunds and webhook", () => {
    let admin
    let demo
    let anna
    let order1
    let payId
    let payId2
    let paidOrder
    let promoOrder
    let cashOrder

    const webhook = async (payload, signature) => {
        const headers = { "Content-Type": "application/json" }
        if (signature !== undefined) headers["X-Signature"] = signature
        const res = await fetch(`${app.baseUrl}/payments/webhook`, {
            method: "POST",
            headers,
            body: JSON.stringify(payload)
        })
        const text = await res.text()
        let json
        try { json = JSON.parse(text) } catch { json = { raw: text } }
        return { status: res.status, json }
    }

    const signedWebhook = (payload) => webhook(payload, buildWebhookSignature(payload))

    before(async () => {
        await app.resetDatabase()
        admin = createClient(app.baseUrl)
        await admin.login("admin", "admin123")
        demo = createClient(app.baseUrl)
        await demo.login("demo", "demo123")
        anna = createClient(app.baseUrl)
        await anna.login("anna", "anna123")
    })

    test("payment endpoints require authentication", async () => {
        expectError(await guest.post("/orders/1/payment"), 401, "Unauthorized")
        expectError(await guest.get("/payments/1"), 401, "Unauthorized")
        expectError(await guest.post("/payments/1/pay", SUCCESS_CARD), 401, "Unauthorized")
    })

    test("online checkout creates an order awaiting payment and a payment attempt", async () => {
        await demo.post("/basket/2/12", { product: 12, selected_count: 2 })
        order1 = expectOk(await demo.post("/orders", checkoutData({ customer_name: "Демо", payment_method: "online" })), 201)

        assert.equal(order1.payment_method, "online")
        assert.equal(order1.payment_status, "pending")
        assert.equal(order1.paid_at, null)
        assert.equal(order1.total, 2580)
        assert.equal(order1.status, "new")

        assert.ok(order1.payment)
        payId = order1.payment._id
        assert.equal(order1.payment.order, order1._id)
        assert.equal(order1.payment.amount, 2580)
        assert.equal(order1.payment.status, "pending")
        assert.equal(order1.payment.provider, "mock")
        assert.match(order1.payment.provider_payment_id, /^mock_[a-f0-9]{32}$/)
        assert.equal(order1.payment.card_last4, null)
        assert.equal(order1.payment.failure_reason, "")
        assert.equal(order1.payment.paidAt, null)

        assert.equal(expectOk(await guest.get("/product/12")).count, 78)
        assert.equal(expectOk(await demo.get("/basket/2")).products.length, 0)

        const myOrders = expectOk(await demo.get("/orders"))
        assert.equal(myOrders[0].payment_status, "pending")
        assert.equal(myOrders[0].paid_at, null)

        const adminOrders = expectOk(await admin.get("/admin/orders"))
        assert.equal(adminOrders[0].payment_status, "pending")
    })

    test("payment is visible to its owner and admin only; pending attempt is reused", async () => {
        const payment = expectOk(await demo.get(`/payments/${payId}`))
        assert.equal(payment.status, "pending")
        assert.equal(payment.order_status, "new")
        assert.equal(payment.order_payment_status, "pending")

        expectError(await anna.get(`/payments/${payId}`), 403, "Access denied")
        assert.equal(expectOk(await admin.get(`/payments/${payId}`))._id, payId)

        expectError(await demo.get("/payments/999999"), 404, "Платёж не найден")
        expectError(await demo.get("/payments/abc"), 404, "Платёж не найден")

        const again = expectOk(await demo.post(`/orders/${order1._id}/payment`))
        assert.equal(again._id, payId, "pending attempt must be reused")
        assert.equal(again.status, "pending")

        expectError(await anna.post(`/orders/${order1._id}/payment`), 404, "Заказ не найден")
    })

    test("payment amount equals order total with promo and delivery", async () => {
        // бутылка x4 = 5160, HIT20 (-1032), курьер 499 -> 4627
        await demo.post("/basket/2/12", { product: 12, selected_count: 4 })
        promoOrder = expectOk(await demo.post("/orders", checkoutData({
            customer_name: "Демо",
            payment_method: "online",
            delivery_method: "courier",
            city: "Казань",
            address: "ул. Баумана, 10",
            promo_code: "HIT20"
        })), 201)

        assert.equal(promoOrder.payment_status, "pending")
        assert.equal(promoOrder.promo_discount, 1032)
        assert.equal(promoOrder.delivery_cost, 499)
        assert.equal(promoOrder.total, 4627)
        assert.equal(promoOrder.payment.amount, 4627)
        assert.equal(promoOrder.payment.status, "pending")
        assert.equal(expectOk(await guest.get("/product/12")).count, 74)
    })

    test("card, cash and other non-online orders stay unpaid without payments", async () => {
        await anna.post("/basket/3/8", { product: 8, selected_count: 1 })
        cashOrder = expectOk(await anna.post("/orders", checkoutData({ customer_name: "Анна", payment_method: "cash" })), 201)

        assert.equal(cashOrder.payment_status, "unpaid")
        assert.equal(cashOrder.paid_at, null)
        assert.ok(!("payment" in cashOrder))
        assert.equal(expectOk(await guest.get("/product/8")).count, 59)

        expectError(await anna.post(`/orders/${cashOrder._id}/payment`), 400, "Заказ не предполагает онлайн-оплату")
        expectError(await anna.post("/orders/999999/payment"), 404, "Заказ не найден")
        expectError(await anna.post("/orders/abc/payment"), 404, "Заказ не найден")
    })

    test("test card data is validated before the payment attempt is processed", async () => {
        const cases = [
            [{}, "Введите номер карты"],
            [{ card_number: "1234", expiry: "12/39", cvc: "123" }, "Неверный номер карты"],
            [{ card_number: "4242 4242 4242 4241", expiry: "12/39", cvc: "123" }, "Неверный номер карты"],
            [{ card_number: "4242 4242 4242 4242", expiry: "", cvc: "123" }, "Введите срок действия в формате ММ/ГГ"],
            [{ card_number: "4242 4242 4242 4242", expiry: "13/39", cvc: "123" }, "Введите срок действия в формате ММ/ГГ"],
            [{ card_number: "4242 4242 4242 4242", expiry: "01/20", cvc: "123" }, "Срок действия карты истёк"],
            [{ card_number: "4242 4242 4242 4242", expiry: "12/39", cvc: "" }, "Введите CVC"],
            [{ card_number: "4242 4242 4242 4242", expiry: "12/39", cvc: "12" }, "CVC должен состоять из 3 цифр"],
            [
                { card_number: "5555 5555 5555 4444", expiry: "12/39", cvc: "123" },
                "Неизвестная тестовая карта. Используйте 4242 4242 4242 4242 или 4000 0000 0000 0002"
            ]
        ]

        for (const [card, message] of cases) {
            expectError(await demo.post(`/payments/${payId}/pay`, card), 400, message)
        }

        expectError(await anna.post(`/payments/${payId}/pay`, SUCCESS_CARD), 403, "Access denied")
        expectError(await demo.post("/payments/999999/pay", SUCCESS_CARD), 404, "Платёж не найден")
        expectError(await demo.post("/payments/abc/pay", SUCCESS_CARD), 404, "Платёж не найден")

        const payment = expectOk(await demo.get(`/payments/${payId}`))
        assert.equal(payment.status, "pending")
        assert.equal(payment.order_payment_status, "pending")
    })

    test("declined card marks the attempt failed and a retry creates a new attempt", async () => {
        const declined = expectOk(await demo.post(`/payments/${payId}/pay`, DECLINE_CARD))
        assert.equal(declined.status, "failed")
        assert.equal(declined.card_last4, "0002")
        assert.equal(declined.failure_reason, "Банк отклонил операцию")
        assert.equal(declined.paidAt, null)

        const orderAfterDecline = expectOk(await demo.get("/orders")).find((order) => order._id === order1._id)
        assert.equal(orderAfterDecline.payment_status, "pending")
        assert.equal(orderAfterDecline.paid_at, null)

        expectError(await demo.post(`/payments/${payId}/pay`, SUCCESS_CARD), 409, "Платёж не прошёл. Создайте новую попытку оплаты")

        const retry = expectOk(await demo.post(`/orders/${order1._id}/payment`))
        payId2 = retry._id
        assert.notEqual(payId2, payId)
        assert.equal(retry.status, "pending")
        assert.equal(retry.amount, 2580)

        const oldPayment = expectOk(await demo.get(`/payments/${payId}`))
        assert.equal(oldPayment.status, "failed")
        assert.equal(oldPayment.failure_reason, "Банк отклонил операцию")
    })

    test("successful test card payment marks payment and order as paid", async () => {
        const paid = expectOk(await demo.post(`/payments/${payId2}/pay`, SUCCESS_CARD))
        assert.equal(paid.status, "succeeded")
        assert.equal(paid.card_last4, "4242")
        assert.equal(paid.failure_reason, "")
        assert.equal(typeof paid.paidAt, "string")

        const payment = expectOk(await demo.get(`/payments/${payId2}`))
        assert.equal(payment.order_payment_status, "paid")
        assert.equal(payment.order_status, "new")

        const myOrder = expectOk(await demo.get("/orders")).find((order) => order._id === order1._id)
        assert.equal(myOrder.payment_status, "paid")
        assert.equal(typeof myOrder.paid_at, "string")

        const adminOrder = expectOk(await admin.get("/admin/orders")).find((order) => order._id === order1._id)
        assert.equal(adminOrder.payment_status, "paid")
        assert.equal(typeof adminOrder.paid_at, "string")

        expectError(await demo.post(`/payments/${payId2}/pay`, SUCCESS_CARD), 409, "Платёж уже оплачен")
        expectError(await demo.post(`/orders/${order1._id}/payment`), 409, "Заказ уже оплачен")

        paidOrder = myOrder
        assert.equal(expectOk(await guest.get("/product/12")).count, 74, "stock must not change on payment")
    })

    test("cancelling a paid order refunds the payment and restores stock", async () => {
        const orders = expectOk(await admin.put("/admin/orders", { _id: paidOrder._id, status: "cancelled" }))
        const cancelled = orders.find((order) => order._id === paidOrder._id)
        assert.equal(cancelled.status, "cancelled")
        assert.equal(cancelled.payment_status, "refunded")

        assert.equal(expectOk(await guest.get("/product/12")).count, 76)

        const payment = expectOk(await demo.get(`/payments/${payId2}`))
        assert.equal(payment.status, "refunded")
        assert.equal(payment.order_payment_status, "refunded")
        assert.equal(payment.card_last4, "4242")

        expectError(await demo.post(`/orders/${paidOrder._id}/payment`), 409, "Заказ отменён")
        expectError(await demo.post(`/payments/${payId2}/pay`, SUCCESS_CARD), 409, "Платёж возвращён")
    })

    test("cancelling an unpaid online order closes its pending attempt", async () => {
        const pendingPayId = promoOrder.payment._id
        const orders = expectOk(await admin.put("/admin/orders", { _id: promoOrder._id, status: "cancelled" }))
        const cancelled = orders.find((order) => order._id === promoOrder._id)
        assert.equal(cancelled.status, "cancelled")
        assert.equal(cancelled.payment_status, "unpaid")
        assert.equal(cancelled.paid_at, null)

        const payment = expectOk(await demo.get(`/payments/${pendingPayId}`))
        assert.equal(payment.status, "failed")
        assert.equal(payment.failure_reason, "Заказ отменён")

        assert.equal(expectOk(await guest.get("/product/12")).count, 80, "stock restored")
        const promos = expectOk(await admin.get("/admin/promo-codes"))
        assert.equal(promos.find((promo) => promo.code === "HIT20").used_count, 0, "promo use returned")

        expectError(await demo.post(`/orders/${promoOrder._id}/payment`), 409, "Заказ отменён")
        expectError(
            await demo.post(`/payments/${pendingPayId}/pay`, SUCCESS_CARD),
            409,
            "Платёж не прошёл. Создайте новую попытку оплаты"
        )

        // отмена заказа с оплатой при получении не трогает оплату
        const cashCancelled = expectOk(await admin.put("/admin/orders", { _id: cashOrder._id, status: "cancelled" }))
            .find((order) => order._id === cashOrder._id)
        assert.equal(cashCancelled.payment_status, "unpaid")
        assert.equal(expectOk(await guest.get("/product/8")).count, 60)
    })

    test("zero-total online order is considered paid immediately", async () => {
        expectOk(await admin.post("/admin/promo-codes", {
            code: "ZERO100",
            discount_percent: 100,
            min_order_total: 0,
            max_uses: "",
            is_active: true,
            expires_at: ""
        }))

        await demo.post("/basket/2/12", { product: 12, selected_count: 1 })
        const order = expectOk(await demo.post("/orders", checkoutData({
            customer_name: "Демо",
            payment_method: "online",
            promo_code: "ZERO100"
        })), 201)

        assert.equal(order.total, 0)
        assert.equal(order.promo_discount, 1290)
        assert.equal(order.payment_status, "paid")
        assert.equal(typeof order.paid_at, "string")
        assert.equal(order.payment, null)
        assert.equal(expectOk(await guest.get("/product/12")).count, 79)

        expectError(await demo.post(`/orders/${order._id}/payment`), 409, "Заказ уже оплачен")

        const cancelled = expectOk(await admin.put("/admin/orders", { _id: order._id, status: "cancelled" }))
            .find((item) => item._id === order._id)
        assert.equal(cancelled.payment_status, "unpaid")
        assert.equal(expectOk(await guest.get("/product/12")).count, 80)
    })

    test("webhook verifies HMAC signature and validates payload", async () => {
        await demo.post("/basket/2/12", { product: 12, selected_count: 1 })
        const order = expectOk(await demo.post("/orders", checkoutData({ customer_name: "Демо", payment_method: "online" })), 201)
        const providerPaymentId = order.payment.provider_payment_id

        const noSignature = await webhook({ provider_payment_id: providerPaymentId, status: "succeeded", card_last4: "4242" })
        expectError(noSignature, 401, "Invalid signature")

        const badSignature = await webhook(
            { provider_payment_id: providerPaymentId, status: "succeeded", card_last4: "4242" },
            "sha256=deadbeef"
        )
        expectError(badSignature, 401, "Invalid signature")

        expectError(
            await signedWebhook({ provider_payment_id: providerPaymentId, status: "weird", card_last4: "4242" }),
            400,
            "Некорректные данные вебхука"
        )
        expectError(
            await signedWebhook({ provider_payment_id: "mock_unknown", status: "succeeded", card_last4: "4242" }),
            404,
            "Платёж не найден"
        )
        expectError(
            await signedWebhook({ provider_payment_id: providerPaymentId, status: "succeeded", card_last4: "42" }),
            400,
            "Некорректные данные вебхука"
        )

        // платёж не изменился после невалидных запросов
        const stillPending = expectOk(await demo.get(`/payments/${order.payment._id}`))
        assert.equal(stillPending.status, "pending")
    })

    test("webhook applies payment result idempotently and does not downgrade paid", async () => {
        const order = expectOk(await demo.get("/orders")).find((item) => item.payment_method === "online" && item.payment_status === "pending")
        assert.ok(order)
        const payment = expectOk(await demo.post(`/orders/${order._id}/payment`))
        const providerPaymentId = payment.provider_payment_id

        const succeeded = expectOk(await signedWebhook({
            provider_payment_id: providerPaymentId,
            status: "succeeded",
            card_last4: "4242"
        }))
        assert.equal(succeeded.status, "succeeded")
        assert.equal(succeeded.card_last4, "4242")
        assert.equal(typeof succeeded.paidAt, "string")

        const updatedOrder = expectOk(await demo.get("/orders")).find((item) => item._id === order._id)
        assert.equal(updatedOrder.payment_status, "paid")
        assert.equal(typeof updatedOrder.paid_at, "string")

        // повторный тот же webhook — без изменений и без ошибки
        const repeated = expectOk(await signedWebhook({
            provider_payment_id: providerPaymentId,
            status: "succeeded",
            card_last4: "4242"
        }))
        assert.equal(repeated.status, "succeeded")
        assert.equal(repeated.paidAt, succeeded.paidAt)

        // поздний failed не должен откатывать успешный платёж
        const lateFailed = expectOk(await signedWebhook({
            provider_payment_id: providerPaymentId,
            status: "failed",
            card_last4: "4242",
            reason: "Отказ"
        }))
        assert.equal(lateFailed.status, "succeeded")
        assert.equal(lateFailed.paidAt, succeeded.paidAt)
        assert.equal(lateFailed.failure_reason, "")

        const orderAfter = expectOk(await demo.get("/orders")).find((item) => item._id === order._id)
        assert.equal(orderAfter.payment_status, "paid")
    })

    test("failed webhook keeps order pending; late success after cancellation is ignored", async () => {
        // anna: online-заказ с неуспешным webhook -> заказ остаётся ожидать оплату
        await anna.post("/basket/3/8", { product: 8, selected_count: 1 })
        const order4 = expectOk(await anna.post("/orders", checkoutData({ customer_name: "Анна", payment_method: "online" })), 201)
        const failed = expectOk(await signedWebhook({
            provider_payment_id: order4.payment.provider_payment_id,
            status: "failed",
            card_last4: "0002",
            reason: "Недостаточно средств"
        }))
        assert.equal(failed.status, "failed")
        assert.equal(failed.failure_reason, "Недостаточно средств")
        assert.equal(failed.card_last4, "0002")

        const pendingOrder4 = expectOk(await anna.get("/orders")).find((item) => item._id === order4._id)
        assert.equal(pendingOrder4.payment_status, "pending")

        // отмена снимает неудачную попытку и возвращает остаток
        const cancelled4 = expectOk(await admin.put("/admin/orders", { _id: order4._id, status: "cancelled" }))
            .find((item) => item._id === order4._id)
        assert.equal(cancelled4.payment_status, "unpaid")
        assert.equal(expectOk(await guest.get("/product/8")).count, 60)

        // успешный webhook после отмены заказа не оплачивает его
        await anna.post("/basket/3/12", { product: 12, selected_count: 1 })
        const order5 = expectOk(await anna.post("/orders", checkoutData({ customer_name: "Анна", payment_method: "online" })), 201)
        const payment5 = order5.payment
        expectOk(await admin.put("/admin/orders", { _id: order5._id, status: "cancelled" }))

        const lateSuccess = expectOk(await signedWebhook({
            provider_payment_id: payment5.provider_payment_id,
            status: "succeeded",
            card_last4: "4242"
        }))
        assert.equal(lateSuccess.status, "failed")
        assert.equal(lateSuccess.failure_reason, "Заказ отменён")

        const order5After = expectOk(await anna.get("/orders")).find((item) => item._id === order5._id)
        assert.equal(order5After.status, "cancelled")
        assert.equal(order5After.payment_status, "unpaid")
        assert.equal(order5After.paid_at, null)
    })
})
