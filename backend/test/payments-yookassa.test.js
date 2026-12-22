const { describe, test, before, after } = require("node:test")
const assert = require("node:assert/strict")
const http = require("node:http")
const { startTestServer } = require("./helpers/server")
const { createClient } = require("./helpers/client")
const { expectError, expectOk, checkoutData } = require("./helpers/assert")

// Локальный stub API ЮKassa: повторяет контракт api.yookassa.ru/v3 для тестов интеграции
let stubServer
let stubUrl
let calls
let remotePayments
let seq
let failNextCreate
let failRefunds

const startStub = async () => {
    calls = { create: [], get: [], cancel: [], refund: [] }
    remotePayments = new Map()
    seq = 0
    failNextCreate = false
    failRefunds = false

    const expectedAuth = `Basic ${Buffer.from("test_shop:test_secret").toString("base64")}`

    stubServer = http.createServer((req, res) => {
        let body = ""
        req.on("data", (chunk) => { body += chunk })
        req.on("end", () => {
            const json = body ? JSON.parse(body) : {}
            const send = (status, payload) => {
                res.writeHead(status, { "Content-Type": "application/json" })
                res.end(JSON.stringify(payload))
            }

            if (req.headers.authorization !== expectedAuth) {
                return send(401, { type: "error", code: "invalid_credentials", description: "Invalid credentials" })
            }

            const path = new URL(req.url, "http://localhost").pathname

            if (req.method === "POST" && path === "/v3/payments") {
                calls.create.push({ body: json, idempotenceKey: req.headers["idempotence-key"] })
                if (failNextCreate) {
                    failNextCreate = false
                    return send(500, { type: "error", code: "internal_server_error", description: "Stub failure" })
                }
                seq += 1
                const id = `yk_${seq}`
                const payment = {
                    id,
                    status: "pending",
                    paid: false,
                    amount: json.amount,
                    confirmation: { type: "redirect", confirmation_url: `https://yoomoney.ru/checkout/payments/v2/contract?orderId=${id}` },
                    description: json.description,
                    metadata: json.metadata,
                    test: true,
                    created_at: new Date().toISOString()
                }
                remotePayments.set(id, payment)
                return send(200, payment)
            }

            const cancelMatch = path.match(/^\/v3\/payments\/([^/]+)\/cancel$/)
            if (req.method === "POST" && cancelMatch) {
                const id = decodeURIComponent(cancelMatch[1])
                calls.cancel.push({ id, idempotenceKey: req.headers["idempotence-key"] })
                const payment = remotePayments.get(id)
                if (!payment) return send(404, { type: "error", code: "not_found", description: "Payment not found" })
                payment.status = "canceled"
                payment.cancellation_details = { party: "merchant", reason: "canceled_by_merchant" }
                return send(200, payment)
            }

            const payMatch = path.match(/^\/v3\/payments\/([^/]+)$/)
            if (req.method === "GET" && payMatch) {
                const id = decodeURIComponent(payMatch[1])
                calls.get.push(id)
                const payment = remotePayments.get(id)
                if (!payment) return send(404, { type: "error", code: "not_found", description: "Payment not found" })
                return send(200, payment)
            }

            if (req.method === "POST" && path === "/v3/refunds") {
                calls.refund.push({ body: json, idempotenceKey: req.headers["idempotence-key"] })
                if (failRefunds) {
                    return send(500, { type: "error", code: "internal_server_error", description: "Refund failed" })
                }
                return send(200, {
                    id: `refund_${calls.refund.length}`,
                    status: "succeeded",
                    payment_id: json.payment_id,
                    amount: json.amount
                })
            }

            send(404, { type: "error", code: "not_found", description: "Not found" })
        })
    })

    await new Promise((resolve) => stubServer.listen(0, "127.0.0.1", resolve))
    stubUrl = `http://127.0.0.1:${stubServer.address().port}/v3`
}

const advanceRemote = (id, patch) => {
    const payment = remotePayments.get(id)
    if (!payment) throw new Error(`Unknown remote payment ${id}`)
    Object.assign(payment, patch)
}

describe("online payment via YooKassa (stubbed API)", () => {
    let app
    let admin
    let demo
    let anna
    let order1
    let pay1
    let order2
    let pay2

    const webhook = async (payload) => {
        const res = await fetch(`${app.baseUrl}/payments/webhook/yookassa`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        })
        const text = await res.text()
        let json
        try { json = JSON.parse(text) } catch { json = { raw: text } }
        return { status: res.status, json }
    }

    const createOnlineOrder = async (customer, quantity = 1) => {
        await demo.post("/basket/2/12", { product: 12, selected_count: quantity })
        return expectOk(await demo.post("/orders", checkoutData({ customer_name: customer, payment_method: "online" })), 201)
    }

    before(async () => {
        await startStub()
        process.env.YOOKASSA_SHOP_ID = "test_shop"
        process.env.YOOKASSA_SECRET_KEY = "test_secret"
        process.env.YOOKASSA_API_URL = stubUrl
        process.env.CLIENT_URL = "http://localhost:5173"

        app = await startTestServer()
        admin = createClient(app.baseUrl)
        await admin.login("admin", "admin123")
        demo = createClient(app.baseUrl)
        await demo.login("demo", "demo123")
        anna = createClient(app.baseUrl)
        await anna.login("anna", "anna123")
    })

    after(async () => {
        await app.close()
        delete process.env.YOOKASSA_SHOP_ID
        delete process.env.YOOKASSA_SECRET_KEY
        delete process.env.YOOKASSA_API_URL
        delete process.env.CLIENT_URL
        await new Promise((resolve) => {
            stubServer.close(resolve)
            stubServer.closeAllConnections?.()
        })
    })

    test("online checkout creates a YooKassa payment with redirect URL", async () => {
        order1 = await createOnlineOrder("Демо", 2)
        pay1 = order1.payment

        assert.equal(order1.payment_status, "pending")
        assert.equal(order1.total, 2580)
        assert.equal(pay1.provider, "yookassa")
        assert.equal(pay1.status, "pending")
        assert.equal(pay1.amount, 2580)
        assert.equal(pay1.provider_payment_id, "yk_1")
        assert.equal(pay1.confirmation_url, "https://yoomoney.ru/checkout/payments/v2/contract?orderId=yk_1")
        assert.equal(pay1.card_last4, null)
        assert.equal(pay1.failure_reason, "")

        assert.equal(calls.create.length, 1)
        const created = calls.create[0]
        assert.deepEqual(created.body, {
            amount: { value: "2580.00", currency: "RUB" },
            capture: true,
            confirmation: { type: "redirect", return_url: `http://localhost:5173/pay/${pay1._id}` },
            description: `Оплата заказа №${order1._id}`,
            metadata: { order_id: String(order1._id) }
        })
        assert.equal(created.idempotenceKey, `order-${order1._id}-payment-${pay1._id}`)
        assert.ok(created.idempotenceKey.length <= 64)

        const fetched = expectOk(await demo.get(`/payments/${pay1._id}`))
        assert.equal(fetched.provider, "yookassa")
        assert.equal(fetched.status, "pending")
        assert.equal(fetched.confirmation_url, pay1.confirmation_url)
        assert.equal(fetched.order_payment_status, "pending")
        assert.ok(calls.get.includes("yk_1"), "pending payment status is refreshed via YooKassa API")

        const again = expectOk(await demo.post(`/orders/${order1._id}/payment`))
        assert.equal(again._id, pay1._id, "pending YooKassa attempt must be reused")
        assert.equal(calls.create.length, 1)

        expectError(
            await demo.post(`/payments/${pay1._id}/pay`, { card_number: "4242 4242 4242 4242", expiry: "12/39", cvc: "123" }),
            400,
            "Оплата этого заказа проходит через ЮKassa — используйте платёжную страницу провайдера"
        )
        assert.equal(expectOk(await demo.get("/product/12")).count, 78)
    })

    test("GET payment syncs the succeeded status and card from YooKassa", async () => {
        advanceRemote("yk_1", {
            status: "succeeded",
            paid: true,
            payment_method: { type: "bank_card", card: { last4: "4477" } }
        })

        const payment = expectOk(await demo.get(`/payments/${pay1._id}`))
        assert.equal(payment.status, "succeeded")
        assert.equal(payment.card_last4, "4477")
        assert.equal(payment.order_payment_status, "paid")
        assert.equal(payment.order_status, "new")
        assert.equal(payment.confirmation_url, pay1.confirmation_url)

        const order = expectOk(await demo.get("/orders")).find((item) => item._id === order1._id)
        assert.equal(order.payment_status, "paid")
        assert.equal(typeof order.paid_at, "string")
    })

    test("canceled YooKassa payment is synced as failed and retry creates a new payment", async () => {
        order2 = await createOnlineOrder("Демо", 1)
        pay2 = order2.payment
        assert.equal(pay2.provider_payment_id, "yk_2")
        assert.equal(pay2.amount, 1290)
        assert.equal(expectOk(await demo.get("/product/12")).count, 77)

        advanceRemote("yk_2", {
            status: "canceled",
            cancellation_details: { party: "issuer", reason: "insufficient_funds" }
        })

        const failed = expectOk(await demo.get(`/payments/${pay2._id}`))
        assert.equal(failed.status, "failed")
        assert.equal(failed.failure_reason, "Недостаточно средств на карте")
        assert.equal(failed.order_payment_status, "pending")

        const retry = expectOk(await demo.post(`/orders/${order2._id}/payment`))
        assert.notEqual(retry._id, pay2._id)
        assert.equal(retry.provider, "yookassa")
        assert.equal(retry.provider_payment_id, "yk_3")
        assert.equal(retry.status, "pending")
        assert.ok(retry.confirmation_url.includes("yk_3"))
        assert.equal(calls.create.length, 3)

        advanceRemote("yk_3", {
            status: "succeeded",
            paid: true,
            payment_method: { type: "bank_card", card: { last4: "4477" } }
        })
        const paid = expectOk(await demo.get(`/payments/${retry._id}`))
        assert.equal(paid.status, "succeeded")
        assert.equal(paid.order_payment_status, "paid")

        const order = expectOk(await demo.get("/orders")).find((item) => item._id === order2._id)
        assert.equal(order.payment_status, "paid")
    })

    test("YooKassa webhook validates notification and applies the authoritative status", async () => {
        const order3 = await createOnlineOrder("Демо", 1)
        const payment3 = order3.payment
        assert.equal(payment3.provider_payment_id, "yk_4")
        assert.equal(expectOk(await demo.get("/product/12")).count, 76)

        expectError(await webhook({}), 400, "Некорректные данные уведомления")
        expectError(
            await webhook({ type: "notification", event: "payment.succeeded", object: { id: "yk_unknown" } }),
            404,
            "Платёж не найден"
        )

        // событие webhook не является источником истины: статус берём из API ЮKassa
        const pendingWebhook = expectOk(await webhook({
            type: "notification",
            event: "payment.succeeded",
            object: { id: payment3.provider_payment_id }
        }))
        assert.equal(pendingWebhook.status, "pending")
        assert.equal(expectOk(await demo.get("/orders")).find((item) => item._id === order3._id).payment_status, "pending")

        advanceRemote("yk_4", {
            status: "succeeded",
            paid: true,
            payment_method: { type: "bank_card", card: { last4: "4477" } }
        })

        const succeeded = expectOk(await webhook({
            type: "notification",
            event: "payment.succeeded",
            object: { id: payment3.provider_payment_id }
        }))
        assert.equal(succeeded.status, "succeeded")
        assert.equal(succeeded.card_last4, "4477")
        assert.equal(typeof succeeded.paidAt, "string")

        const orderAfter = expectOk(await demo.get("/orders")).find((item) => item._id === order3._id)
        assert.equal(orderAfter.payment_status, "paid")

        const repeated = expectOk(await webhook({
            type: "notification",
            event: "payment.succeeded",
            object: { id: payment3.provider_payment_id }
        }))
        assert.equal(repeated.status, "succeeded")
        assert.equal(repeated.paidAt, succeeded.paidAt, "repeated webhook is idempotent")

        // чужой metadata.order_id — отклоняем
        advanceRemote("yk_4", { metadata: { order_id: "999999" } })
        expectError(
            await webhook({ type: "notification", event: "payment.succeeded", object: { id: payment3.provider_payment_id } }),
            400,
            "Некорректные данные уведомления"
        )
        advanceRemote("yk_4", { metadata: { order_id: String(order3._id) } })

        // уведомления о возвратах подтверждаем, но статус платежа ими не меняем
        const refundEvent = expectOk(await webhook({ type: "notification", event: "refund.succeeded", object: { id: "refund_1" } }))
        assert.equal(refundEvent.ignored, true)

        // без ключей ЮKassa webhook недоступен
        delete process.env.YOOKASSA_SHOP_ID
        delete process.env.YOOKASSA_SECRET_KEY
        expectError(
            await webhook({ type: "notification", event: "payment.succeeded", object: { id: payment3.provider_payment_id } }),
            503,
            "ЮKassa не настроена"
        )
        process.env.YOOKASSA_SHOP_ID = "test_shop"
        process.env.YOOKASSA_SECRET_KEY = "test_secret"
    })

    test("cancelling a paid order refunds through YooKassa and failed refund is rolled back", async () => {
        assert.equal(expectOk(await demo.get("/product/12")).count, 76)

        const cancelled = expectOk(await admin.put("/admin/orders", { _id: order1._id, status: "cancelled" }))
            .find((order) => order._id === order1._id)
        assert.equal(cancelled.status, "cancelled")
        assert.equal(cancelled.payment_status, "refunded")

        assert.equal(calls.refund.length, 1)
        assert.deepEqual(calls.refund[0].body, {
            payment_id: "yk_1",
            amount: { value: "2580.00", currency: "RUB" }
        })
        assert.equal(calls.refund[0].idempotenceKey, `refund-order-${order1._id}-payment-${pay1._id}`)

        assert.equal(expectOk(await demo.get("/product/12")).count, 78, "stock restored")
        assert.equal(expectOk(await demo.get(`/payments/${pay1._id}`)).status, "refunded")
        assert.equal(expectOk(await demo.get(`/payments/${pay1._id}`)).order_payment_status, "refunded")

        // платёж прошёл, но возврат в ЮKassa падает — отмена заказа откатывается целиком
        const order4 = await createOnlineOrder("Демо", 1)
        const payment4 = order4.payment
        assert.equal(payment4.provider_payment_id, "yk_5")
        assert.equal(expectOk(await demo.get("/product/12")).count, 77)

        advanceRemote("yk_5", {
            status: "succeeded",
            paid: true,
            payment_method: { type: "bank_card", card: { last4: "4477" } }
        })
        assert.equal(expectOk(await demo.get(`/payments/${payment4._id}`)).status, "succeeded")

        failRefunds = true
        expectError(
            await admin.put("/admin/orders", { _id: order4._id, status: "cancelled" }),
            502,
            "Не удалось оформить возврат в ЮKassa. Попробуйте позже"
        )

        const order4AfterFailure = expectOk(await admin.get("/admin/orders")).find((order) => order._id === order4._id)
        assert.equal(order4AfterFailure.status, "new")
        assert.equal(order4AfterFailure.payment_status, "paid")
        assert.equal(expectOk(await demo.get(`/payments/${payment4._id}`)).status, "succeeded")
        assert.equal(expectOk(await demo.get("/product/12")).count, 77, "stock not restored on rollback")

        failRefunds = false
        const cancelled4 = expectOk(await admin.put("/admin/orders", { _id: order4._id, status: "cancelled" }))
            .find((order) => order._id === order4._id)
        assert.equal(cancelled4.status, "cancelled")
        assert.equal(cancelled4.payment_status, "refunded")
        assert.equal(expectOk(await demo.get("/product/12")).count, 78)

        // повторная попытка возврата использует тот же Idempotence-Key
        assert.equal(calls.refund.length, 3)
        assert.equal(calls.refund[1].idempotenceKey, calls.refund[2].idempotenceKey)
        assert.equal(calls.refund[2].idempotenceKey, `refund-order-${order4._id}-payment-${payment4._id}`)
    })

    test("cancelling a pending YooKassa order cancels the payment in YooKassa too", async () => {
        const order5 = await createOnlineOrder("Демо", 1)
        const payment5 = order5.payment
        assert.equal(payment5.provider_payment_id, "yk_6")
        assert.equal(expectOk(await demo.get("/product/12")).count, 77)

        const cancelled = expectOk(await admin.put("/admin/orders", { _id: order5._id, status: "cancelled" }))
            .find((order) => order._id === order5._id)
        assert.equal(cancelled.status, "cancelled")
        assert.equal(cancelled.payment_status, "unpaid")

        assert.equal(calls.cancel.length, 1)
        assert.equal(calls.cancel[0].id, "yk_6")
        assert.equal(calls.cancel[0].idempotenceKey, `cancel-order-${order5._id}-payment-${payment5._id}`)
        assert.equal(remotePayments.get("yk_6").status, "canceled")

        const payment = expectOk(await demo.get(`/payments/${payment5._id}`))
        assert.equal(payment.status, "failed")
        assert.equal(payment.failure_reason, "Заказ отменён")
        assert.equal(expectOk(await demo.get("/product/12")).count, 78)
    })

    test("YooKassa API failure on payment creation rolls back the order", async () => {
        const stockBefore = expectOk(await demo.get("/product/12")).count
        const ordersBefore = expectOk(await demo.get("/orders")).length
        await demo.post("/basket/2/12", { product: 12, selected_count: 1 })

        failNextCreate = true
        expectError(
            await demo.post("/orders", checkoutData({ customer_name: "Демо", payment_method: "online" })),
            502,
            "Платёжный сервис ЮKassa временно недоступен. Попробуйте позже"
        )

        assert.equal(expectOk(await demo.get("/orders")).length, ordersBefore, "order must not be created")
        assert.equal(expectOk(await demo.get("/product/12")).count, stockBefore, "stock must not change")
        assert.equal(expectOk(await demo.get("/basket/2")).products.length, 1, "basket must be preserved")

        // повторная попытка проходит и создаёт платёж ЮKassa
        const retry = expectOk(await demo.post("/orders", checkoutData({ customer_name: "Демо", payment_method: "online" })), 201)
        assert.equal(retry.payment.provider, "yookassa")
        assert.equal(retry.payment.provider_payment_id, "yk_7")
        assert.equal(retry.payment.status, "pending")
        assert.equal(expectOk(await demo.get("/product/12")).count, stockBefore - 1)
    })

    test("without YooKassa keys the shop falls back to the built-in emulator", async () => {
        delete process.env.YOOKASSA_SHOP_ID
        delete process.env.YOOKASSA_SECRET_KEY

        const order = await createOnlineOrder("Демо", 1)
        assert.equal(order.payment.provider, "mock")
        assert.match(order.payment.provider_payment_id, /^mock_[a-f0-9]{32}$/)
        assert.equal(order.payment.confirmation_url, "")
        assert.equal(order.payment_status, "pending")

        process.env.YOOKASSA_SHOP_ID = "test_shop"
        process.env.YOOKASSA_SECRET_KEY = "test_secret"
    })
})
