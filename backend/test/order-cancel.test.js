const { describe, test, before, after } = require("node:test")
const assert = require("node:assert/strict")
const { startTestServer } = require("./helpers/server")
const { createClient } = require("./helpers/client")
const { expectError, expectOk, checkoutData } = require("./helpers/assert")

let app
let guest

before(async () => {
    app = await startTestServer()
    guest = createClient(app.baseUrl)
})

after(async () => {
    await app.close()
})

describe("order cancellation by customer and status history", () => {
    let admin
    let demo
    let anna

    const SUCCESS_CARD = { card_number: "4242 4242 4242 4242", expiry: "12/39", cvc: "123" }

    const getProductCount = async (id) => expectOk(await guest.get(`/product/${id}`)).count
    const getPromoUsed = async (code) => expectOk(await admin.get("/admin/promo-codes")).find((promo) => promo.code === code).used_count
    const findUserOrder = async (client, orderId) => expectOk(await client.get("/orders")).find((order) => order._id === orderId)
    const findAdminOrder = async (orderId) => expectOk(await admin.get("/admin/orders")).find((order) => order._id === orderId)

    before(async () => {
        await app.resetDatabase()
        admin = createClient(app.baseUrl)
        await admin.login("admin", "admin123")
        demo = createClient(app.baseUrl)
        await demo.login("demo", "demo123")
        anna = createClient(app.baseUrl)
        await anna.login("anna", "anna123")
    })

    test("user can cancel own new order; stock, promo and pending payment are released", async () => {
        expectError(await guest.post("/orders/1/cancel", { reason: "Передумал" }), 401, "Unauthorized")

        // бутылка x2 = 2580, SALE10 (-258) -> 2322, онлайн-оплата
        await demo.post("/basket/2/12", { product: 12, selected_count: 2 })
        const order = expectOk(await demo.post("/orders", checkoutData({
            customer_name: "Демо",
            payment_method: "online",
            promo_code: "SALE10"
        })), 201)
        const payId = order.payment._id

        assert.equal(order.payment_status, "pending")
        assert.equal(order.total, 2322)
        assert.equal(order.status_history.length, 1)
        assert.equal(order.status_history[0].status, "new")
        assert.equal(order.status_history[0].comment, "Заказ оформлен")
        assert.equal(order.status_history[0].changed_by_name, "Демо")
        assert.equal(typeof order.status_history[0].createdAt, "string")
        assert.equal(await getProductCount(12), 78)
        assert.equal(await getPromoUsed("SALE10"), 1)

        expectError(await anna.post(`/orders/${order._id}/cancel`, { reason: "Чужой заказ" }), 404, "Заказ не найден")

        const cancelled = expectOk(await demo.post(`/orders/${order._id}/cancel`, { reason: "  Передумал  " }))
        assert.equal(cancelled._id, order._id)
        assert.equal(cancelled.status, "cancelled")
        assert.equal(cancelled.payment_status, "unpaid")
        assert.equal(cancelled.paid_at, null)
        assert.equal(cancelled.total, 2322)
        assert.equal(cancelled.items.length, 1)

        assert.equal(cancelled.status_history.length, 2)
        assert.equal(cancelled.status_history[0].status, "new")
        const lastEntry = cancelled.status_history[1]
        assert.equal(lastEntry.status, "cancelled")
        assert.equal(lastEntry.comment, "Отменён покупателем: Передумал")
        assert.equal(lastEntry.changed_by_name, "Демо")
        assert.ok(new Date(lastEntry.createdAt) >= new Date(cancelled.status_history[0].createdAt))

        assert.equal(await getProductCount(12), 80, "stock restored")
        assert.equal(await getPromoUsed("SALE10"), 0, "promo use returned")
        const payment = expectOk(await demo.get(`/payments/${payId}`))
        assert.equal(payment.status, "failed")
        assert.equal(payment.failure_reason, "Заказ отменён")
        assert.equal(payment.order_payment_status, "unpaid")

        const fromList = await findUserOrder(demo, order._id)
        assert.equal(fromList.status, "cancelled")
        assert.equal(fromList.status_history.length, 2)

        expectError(await demo.post(`/orders/${order._id}/cancel`, { reason: "Ещё раз" }), 409, "Заказ уже отменён")
        expectError(await demo.post("/orders/999999/cancel"), 404, "Заказ не найден")
        expectError(await demo.post("/orders/abc/cancel"), 404, "Заказ не найден")

        // промокод снова доступен
        const promo = expectOk(await demo.post("/promo-codes/validate", { code: "SALE10", items_total: 1000 }))
        assert.equal(promo.discount_amount, 100)
    })

    test("processing and paid orders can be cancelled; done order cannot; history records admin actions", async () => {
        // смартфон x1 = 49491, онлайн-оплата и успешная оплата
        await demo.post("/basket/2/1", { product: 1, selected_count: 1 })
        const order2 = expectOk(await demo.post("/orders", checkoutData({ customer_name: "Демо", payment_method: "online" })), 201)
        const payId = order2.payment._id
        expectOk(await demo.post(`/payments/${payId}/pay`, SUCCESS_CARD))
        assert.equal(await getProductCount(1), 23)

        expectOk(await admin.put("/admin/orders", { _id: order2._id, status: "processing" }))
        let adminOrder = await findAdminOrder(order2._id)
        assert.equal(adminOrder.status, "processing")
        assert.equal(adminOrder.status_history.length, 2)
        assert.equal(adminOrder.status_history[1].status, "processing")
        assert.equal(adminOrder.status_history[1].comment, "Заказ взят в обработку")
        assert.equal(adminOrder.status_history[1].changed_by_name, "Admin")

        // повторное сохранение того же статуса не добавляет запись в историю
        expectOk(await admin.put("/admin/orders", { _id: order2._id, status: "processing" }))
        assert.equal((await findAdminOrder(order2._id)).status_history.length, 2)

        const cancelled = expectOk(await demo.post(`/orders/${order2._id}/cancel`, { reason: "" }))
        assert.equal(cancelled.status, "cancelled")
        assert.equal(cancelled.payment_status, "refunded")
        assert.equal(typeof cancelled.paid_at, "string", "paid_at is kept after refund")
        assert.equal(cancelled.status_history.length, 3)
        assert.equal(cancelled.status_history[2].status, "cancelled")
        assert.equal(cancelled.status_history[2].comment, "Заказ отменён покупателем")
        assert.equal(cancelled.status_history[2].changed_by_name, "Демо")
        assert.equal(await getProductCount(1), 24, "smartphone stock restored")
        assert.equal(expectOk(await demo.get(`/payments/${payId}`)).status, "refunded")

        // выполненный заказ отменить нельзя
        await demo.post("/basket/2/2", { product: 2, selected_count: 1 })
        const order3 = expectOk(await demo.post("/orders", checkoutData({ customer_name: "Демо", payment_method: "card" })), 201)
        expectOk(await admin.put("/admin/orders", { _id: order3._id, status: "done" }))
        adminOrder = await findAdminOrder(order3._id)
        assert.equal(adminOrder.status_history.length, 2)
        assert.equal(adminOrder.status_history[1].comment, "Заказ выполнен")

        expectError(await demo.post(`/orders/${order3._id}/cancel`, { reason: "Передумал" }), 409, "Выполненный заказ нельзя отменить")
        const stillDone = await findUserOrder(demo, order3._id)
        assert.equal(stillDone.status, "done")
        assert.equal(stillDone.status_history.length, 2)
        assert.equal(await getProductCount(2), 39, "headphones stock stays deducted (40 -> 39)")
    })

    test("admin cancellation writes history and cancelled orders stay locked", async () => {
        await anna.post("/basket/3/12", { product: 12, selected_count: 1 })
        const order4 = expectOk(await anna.post("/orders", checkoutData({ customer_name: "Анна", payment_method: "cash" })), 201)
        assert.equal(await getProductCount(12), 79)

        expectOk(await admin.put("/admin/orders", { _id: order4._id, status: "cancelled" }))
        const adminOrder = await findAdminOrder(order4._id)
        assert.equal(adminOrder.status, "cancelled")
        assert.equal(adminOrder.status_history.length, 2)
        assert.equal(adminOrder.status_history[1].status, "cancelled")
        assert.equal(adminOrder.status_history[1].comment, "Заказ отменён магазином")
        assert.equal(adminOrder.status_history[1].changed_by_name, "Admin")
        assert.equal(await getProductCount(12), 80)

        const userOrder = await findUserOrder(anna, order4._id)
        assert.equal(userOrder.payment_status, "unpaid")
        assert.equal(userOrder.status_history[1].changed_by_name, "Admin")

        expectError(await admin.put("/admin/orders", { _id: order4._id, status: "processing" }), 409, "Нельзя изменить статус отменённого заказа")
        expectError(await admin.put("/admin/orders", { _id: order4._id, status: "shipped" }), 400, "Недопустимый статус заказа")
        expectError(await admin.put("/admin/orders", { _id: 999999, status: "done" }), 404, "Заказ не найден")
    })

    test("cancelling an online order with promo and courier returns everything", async () => {
        // бутылка x4 = 5160, HIT20 (-1032), курьер 499 -> 4627
        await demo.post("/basket/2/12", { product: 12, selected_count: 4 })
        const order5 = expectOk(await demo.post("/orders", checkoutData({
            customer_name: "Демо",
            payment_method: "online",
            delivery_method: "courier",
            city: "Казань",
            address: "ул. Баумана, 10",
            promo_code: "HIT20"
        })), 201)
        expectOk(await demo.post(`/payments/${order5.payment._id}/pay`, SUCCESS_CARD))

        assert.equal(order5.total, 4627)
        assert.equal(order5.promo_discount, 1032)
        assert.equal(await getProductCount(12), 76)
        assert.equal(await getPromoUsed("HIT20"), 1)

        const cancelled = expectOk(await demo.post(`/orders/${order5._id}/cancel`, { reason: "Изменились сроки доставки" }))
        assert.equal(cancelled.status, "cancelled")
        assert.equal(cancelled.payment_status, "refunded")
        assert.equal(cancelled.promo_discount, 1032)
        assert.equal(cancelled.status_history.at(-1).comment, "Отменён покупателем: Изменились сроки доставки")
        assert.equal(await getProductCount(12), 80)
        assert.equal(await getPromoUsed("HIT20"), 0)
        assert.equal(expectOk(await demo.get(`/payments/${order5.payment._id}`)).status, "refunded")
    })

    test("status history keeps actor names after user deletion", async () => {
        const tmp = createClient(app.baseUrl)
        expectOk(await tmp.register("Temp Buyer", "tmpbuyer", "pass123"))
        await tmp.post("/basket/4/12", { product: 12, selected_count: 1 })
        const order = expectOk(await tmp.post("/orders", checkoutData({ customer_name: "Temp Buyer" })), 201)

        expectOk(await admin.put("/admin/orders", { _id: order._id, status: "processing" }))
        const users = expectOk(await admin.get("/admin/users"))
        const tmpUser = users.find((user) => user.login === "tmpbuyer")
        expectOk(await admin.delete(`/admin/users/${tmpUser._id}`))

        const adminOrder = await findAdminOrder(order._id)
        assert.ok(adminOrder)
        assert.equal(adminOrder.user, null)
        assert.equal(adminOrder.status, "processing")
        assert.deepEqual(adminOrder.status_history.map((entry) => [entry.status, entry.changed_by_name]), [
            ["new", "Temp Buyer"],
            ["processing", "Admin"]
        ])
    })
})
