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

describe("checkout: contacts, delivery and payment", () => {
    let buyer
    let buyerId
    let admin
    let order1
    let order2
    let order3

    before(async () => {
        await app.resetDatabase()
        admin = createClient(app.baseUrl)
        await admin.login("admin", "admin123")
        buyer = createClient(app.baseUrl)
        buyerId = expectOk(await buyer.register("Checkout Buyer", "checkout1", "pass123"))._id
    })

    test("checkout requires authentication", async () => {
        expectError(await guest.post("/orders", checkoutData()), 401, "Unauthorized")
        expectError(await guest.get("/orders"), 401, "Unauthorized")
    })

    test("checkout with an empty basket -> 400 'Корзина пуста'", async () => {
        expectError(await buyer.post("/orders", checkoutData()), 400, "Корзина пуста")
        assert.deepEqual(expectOk(await buyer.get("/orders")), [])
    })

    test("checkout validation rejects invalid contacts, delivery and payment", async () => {
        await buyer.post(`/basket/${buyerId}/12`, { product: 12, selected_count: 1 })

        expectError(await buyer.post("/orders"), 400, "Укажите имя получателя")
        expectError(await buyer.post("/orders", checkoutData({ customer_name: " " })), 400, "Укажите имя получателя")
        expectError(await buyer.post("/orders", checkoutData({ phone: "12345" })), 400, "Укажите корректный телефон")
        expectError(await buyer.post("/orders", checkoutData({ delivery_method: "drone" })), 400, "Выберите способ доставки")
        expectError(await buyer.post("/orders", checkoutData({ delivery_method: "courier", city: "", address: "" })), 400, "Укажите город и адрес доставки")
        expectError(await buyer.post("/orders", checkoutData({ payment_method: "crypto" })), 400, "Выберите способ оплаты")

        assert.deepEqual(expectOk(await buyer.get("/orders")), [])
        const basket = expectOk(await buyer.get(`/basket/${buyerId}`))
        assert.equal(basket.products.length, 1)
    })

    test("pickup order: free delivery, fields saved, stock deducted, basket cleared", async () => {
        const res = await buyer.post("/orders", checkoutData({
            city: "Москва",
            address: "ул. Лишняя, 1",
            comment: "Позвонить за час"
        }))
        order1 = expectOk(res, 201)
        assert.equal(order1.status, "new")
        assert.equal(order1.delivery_method, "pickup")
        assert.equal(order1.delivery_cost, 0)
        assert.equal(order1.items_total, 1290)
        assert.equal(order1.total, 1290)
        assert.equal(order1.customer_name, "Иван Петров")
        assert.equal(order1.phone, "+7 900 123-45-67")
        assert.equal(order1.payment_method, "card")
        assert.equal(order1.comment, "Позвонить за час")
        assert.equal(order1.city, "")
        assert.equal(order1.address, "")

        assert.equal(expectOk(await guest.get("/product/12")).count, 79)
        assert.equal(expectOk(await buyer.get(`/basket/${buyerId}`)).products.length, 0)
    })

    test("courier order under 10000 adds 499 delivery cost", async () => {
        await buyer.post(`/basket/${buyerId}/12`, { product: 12, selected_count: 2 })
        const res = await buyer.post("/orders", checkoutData({
            phone: "8 (900) 123-45-67",
            delivery_method: "courier",
            city: "Казань",
            address: "ул. Баумана, 10, кв. 5",
            payment_method: "cash"
        }))
        order2 = expectOk(res, 201)
        assert.equal(order2.delivery_method, "courier")
        assert.equal(order2.items_total, 2580)
        assert.equal(order2.delivery_cost, 499)
        assert.equal(order2.total, 3079)
        assert.equal(order2.city, "Казань")
        assert.equal(order2.address, "ул. Баумана, 10, кв. 5")
        assert.equal(order2.phone, "8 (900) 123-45-67")
        assert.equal(order2.payment_method, "cash")

        assert.equal(expectOk(await guest.get("/product/12")).count, 77)
    })

    test("courier order from 10000 has free delivery", async () => {
        await buyer.post(`/basket/${buyerId}/1`, { product: 1, selected_count: 1 })
        const res = await buyer.post("/orders", checkoutData({
            phone: "9001234567",
            delivery_method: "courier",
            city: "Санкт-Петербург",
            address: "Невский пр., 20"
        }))
        order3 = expectOk(res, 201)
        assert.equal(order3.items_total, 49491)
        assert.equal(order3.delivery_cost, 0)
        assert.equal(order3.total, 49491)
        assert.equal(order3.city, "Санкт-Петербург")

        assert.equal(expectOk(await guest.get("/product/1")).count, 23)
    })

    test("buyer sees own orders newest first with delivery details", async () => {
        const orders = expectOk(await buyer.get("/orders"))
        assert.equal(orders.length, 3)
        assert.equal(orders[0]._id, order3._id)
        assert.equal(orders[2]._id, order1._id)
        assert.equal(orders[0].delivery_method, "courier")
        assert.equal(orders[0].city, "Санкт-Петербург")
        assert.equal(orders[0].items_total, 49491)
        assert.equal(orders[0].delivery_cost, 0)
        assert.equal(orders[0].total, 49491)
    })

    test("admin sees all orders with buyer and contact info", async () => {
        const orders = expectOk(await admin.get("/admin/orders"))
        assert.equal(orders.length, 3)
        const adminOrder2 = orders.find((order) => order._id === order2._id)
        assert.ok(adminOrder2)
        assert.equal(adminOrder2.user_name, "Checkout Buyer")
        assert.equal(adminOrder2.user_login, "checkout1")
        assert.equal(adminOrder2.customer_name, "Иван Петров")
        assert.equal(adminOrder2.phone, "8 (900) 123-45-67")
        assert.equal(adminOrder2.city, "Казань")
        assert.equal(adminOrder2.address, "ул. Баумана, 10, кв. 5")
        assert.equal(adminOrder2.payment_method, "cash")
        assert.equal(adminOrder2.delivery_cost, 499)
        assert.equal(adminOrder2.total, 3079)
    })

    test("cancelling an order keeps delivery info and restores stock", async () => {
        const res = await admin.put("/admin/orders", { _id: order2._id, status: "cancelled" })
        const cancelled = expectOk(res).find((order) => order._id === order2._id)
        assert.equal(cancelled.status, "cancelled")
        assert.equal(cancelled.delivery_cost, 499)
        assert.equal(cancelled.total, 3079)
        assert.equal(cancelled.customer_name, "Иван Петров")

        assert.equal(expectOk(await guest.get("/product/12")).count, 79)
    })
})

describe("checkout: stock limits and rollback", () => {
    let buyer
    let buyerId
    let admin

    before(async () => {
        await app.resetDatabase()
        admin = createClient(app.baseUrl)
        await admin.login("admin", "admin123")
        buyer = createClient(app.baseUrl)
        buyerId = expectOk(await buyer.register("Stock Buyer", "stockbuyer", "pass123"))._id
    })

    test("checkout over stock -> 409, nothing is deducted or cleared", async () => {
        await buyer.post(`/basket/${buyerId}/2`, { product: 2, selected_count: 41 })
        const res = await buyer.post("/orders", checkoutData())
        expectError(res, 409, "Недостаточно товара «Наушники Aurora Pro» на складе: доступно 40")

        assert.equal(expectOk(await guest.get("/product/2")).count, 40)
        assert.deepEqual(expectOk(await buyer.get("/orders")), [])
        const basket = expectOk(await buyer.get(`/basket/${buyerId}`))
        assert.equal(basket.products.length, 1)
        assert.equal(basket.products[0].selected_count, 41)
    })

    test("successful checkout snapshots item price and discount", async () => {
        await buyer.put(`/basket/${buyerId}/2/selected_count`, { selected_count: 2 })
        const order = expectOk(await buyer.post("/orders", checkoutData()), 201)
        assert.equal(order.total, 21232)

        assert.equal(order.items.length, 1)
        const item = order.items[0]
        assert.equal(item.product_id, 2)
        assert.equal(item.title, "Наушники Aurora Pro")
        assert.equal(item.price, 12490)
        assert.equal(item.discount, 15)
        assert.equal(item.quantity, 2)
        assert.equal(item.total, 21232)

        assert.equal(expectOk(await guest.get("/product/2")).count, 38)
        assert.equal(expectOk(await buyer.get(`/basket/${buyerId}`)).products.length, 0)
    })

    test("multi-item failure rolls back the whole order", async () => {
        await buyer.post(`/basket/${buyerId}/11`, { product: 11, selected_count: 1 })
        await buyer.post(`/basket/${buyerId}/5`, { product: 5, selected_count: 36 })

        const res = await buyer.post("/orders", checkoutData())
        expectError(res, 409, "Недостаточно товара «Настольная лампа Lumen» на складе: доступно 35")

        assert.equal(expectOk(await guest.get("/product/11")).count, 14, "no partial deduction for dumbbells")
        assert.equal(expectOk(await guest.get("/product/5")).count, 35)
        assert.equal(expectOk(await buyer.get("/orders")).length, 1)
        const basket = expectOk(await buyer.get(`/basket/${buyerId}`))
        assert.equal(basket.products.length, 2)
    })

    test("multi-item checkout deducts stock for every item", async () => {
        await buyer.put(`/basket/${buyerId}/5/selected_count`, { selected_count: 2 })
        const order = expectOk(await buyer.post("/orders", checkoutData()), 201)
        assert.equal(order.items.length, 2)
        assert.equal(order.total, 5941 + 2 * 3141)

        const dumbbells = order.items.find((item) => item.product_id === 11)
        const lamp = order.items.find((item) => item.product_id === 5)
        assert.equal(dumbbells.total, 5941)
        assert.equal(lamp.quantity, 2)
        assert.equal(lamp.total, 6282)

        assert.equal(expectOk(await guest.get("/product/11")).count, 13)
        assert.equal(expectOk(await guest.get("/product/5")).count, 33)
        assert.equal(expectOk(await buyer.get(`/basket/${buyerId}`)).products.length, 0)

        const orders = expectOk(await buyer.get("/orders"))
        assert.equal(orders.length, 2)
        assert.equal(orders[0]._id, order._id)
    })

    test("admin sees only own orders", async () => {
        assert.deepEqual(expectOk(await admin.get("/orders")), [])
        expectError(await admin.post("/orders", checkoutData()), 400, "Корзина пуста")
    })

    test("order history survives product deletion with snapshot fields", async () => {
        expectOk(await admin.delete("/admin/products/11"))

        const orders = expectOk(await buyer.get("/orders"))
        const order = orders[0]
        const deletedItem = order.items.find((item) => item.title === "Гантели разборные 20 кг")
        assert.ok(deletedItem)
        assert.equal(deletedItem.product_id, null)
        assert.equal(deletedItem.price, 6990)
        assert.equal(deletedItem.discount, 15)
        assert.equal(deletedItem.quantity, 1)
        assert.equal(deletedItem.total, 5941)
        assert.equal(order.total, 5941 + 2 * 3141)
    })
})

describe("admin orders: statuses, cancellation and stock restore", () => {
    let admin
    let buyer
    let buyerId
    let order1
    let order2

    before(async () => {
        await app.resetDatabase()
        admin = createClient(app.baseUrl)
        await admin.login("admin", "admin123")
        buyer = createClient(app.baseUrl)
        buyerId = expectOk(await buyer.register("Buyer One", "buyer1", "pass123"))._id

        await buyer.post(`/basket/${buyerId}/1`, { product: 1, selected_count: 1 })
        order1 = expectOk(await buyer.post("/orders", checkoutData()), 201)

        await buyer.post(`/basket/${buyerId}/12`, { product: 12, selected_count: 2 })
        order2 = expectOk(await buyer.post("/orders", checkoutData()), 201)
    })

    test("admin orders require admin rights", async () => {
        expectError(await guest.get("/admin/orders"), 401, "Unauthorized")

        const asUser = await buyer.get("/admin/orders")
        assert.equal(asUser.json.error, "Access denied")
        assert.ok(!asUser.json.data)

        const putAsUser = await buyer.put("/admin/orders", { _id: order1._id, status: "done" })
        assert.equal(putAsUser.json.error, "Access denied")
        assert.ok(!putAsUser.json.data)
    })

    test("admin sees all orders newest first with buyer, items and totals", async () => {
        const orders = expectOk(await admin.get("/admin/orders"))
        assert.equal(orders.length, 2)
        assert.equal(orders[0]._id, order2._id)
        assert.equal(orders[1]._id, order1._id)
        assert.ok(orders.every((order) => order.user === buyerId && order.user_name === "Buyer One" && order.user_login === "buyer1"))
        assert.ok(orders.every((order) => order.status === "new"))

        assert.equal(orders[0].total, 2580)
        assert.equal(orders[0].items.length, 1)
        assert.equal(orders[0].items[0].title, "Бутылка для воды Aqua 750 мл")
        assert.equal(orders[0].items[0].quantity, 2)
        assert.equal(orders[1].total, 49491)
        assert.equal(orders[1].items[0].title, "Смартфон Nova")
    })

    test("admin changes order status and buyer sees the update", async () => {
        const res = await admin.put("/admin/orders", { _id: order1._id, status: "processing" })
        const updated = expectOk(res).find((order) => order._id === order1._id)
        assert.equal(updated.status, "processing")

        const buyerOrders = expectOk(await buyer.get("/orders"))
        assert.equal(buyerOrders.find((order) => order._id === order1._id).status, "processing")

        const done = await admin.put("/admin/orders", { _id: order2._id, status: "done" })
        assert.equal(expectOk(done).find((order) => order._id === order2._id).status, "done")
    })

    test("cancelling an order restores stock exactly once", async () => {
        assert.equal(expectOk(await guest.get("/product/1")).count, 23)

        const cancelled = expectOk(await admin.put("/admin/orders", { _id: order1._id, status: "cancelled" }))
        assert.equal(cancelled.find((order) => order._id === order1._id).status, "cancelled")
        assert.equal(expectOk(await guest.get("/product/1")).count, 24, "smartphone restocked 23 -> 24")

        const again = await admin.put("/admin/orders", { _id: order1._id, status: "cancelled" })
        expectOk(again)
        assert.equal(expectOk(await guest.get("/product/1")).count, 24, "repeated cancel must not restock twice")
    })

    test("cancelled order status is locked", async () => {
        const res = await admin.put("/admin/orders", { _id: order1._id, status: "processing" })
        assert.equal(res.json.error, "Нельзя изменить статус отменённого заказа")
        assert.equal(res.json.data, null)

        const orders = expectOk(await admin.get("/admin/orders"))
        assert.equal(orders.find((order) => order._id === order1._id).status, "cancelled")
    })

    test("cancelling another order restores its own items", async () => {
        assert.equal(expectOk(await guest.get("/product/12")).count, 78)
        expectOk(await admin.put("/admin/orders", { _id: order2._id, status: "cancelled" }))
        assert.equal(expectOk(await guest.get("/product/12")).count, 80)
    })

    test("status and order id validation", async () => {
        const badStatus = await admin.put("/admin/orders", { _id: order2._id, status: "shipped" })
        assert.equal(badStatus.json.error, "Недопустимый статус заказа")
        assert.equal(badStatus.json.data, null)

        const cancelledLocked = await admin.put("/admin/orders", { _id: order2._id, status: "done" })
        assert.equal(cancelledLocked.json.error, "Нельзя изменить статус отменённого заказа")

        const missing = await admin.put("/admin/orders", { _id: 999999, status: "done" })
        assert.equal(missing.json.error, "Заказ не найден")
        assert.equal(missing.json.data, null)

        const invalid = await admin.put("/admin/orders", { _id: "abc", status: "done" })
        assert.equal(invalid.json.error, "Заказ не найден")
    })

    test("orders survive buyer deletion and other admin sections still work", async () => {
        expectOk(await admin.delete(`/admin/users/${buyerId}`))

        const orders = expectOk(await admin.get("/admin/orders"))
        assert.equal(orders.length, 2)
        assert.ok(orders.every((order) => order.user === null && order.user_name === null && order.user_login === null))

        assert.equal(expectOk(await admin.get("/admin/users")).length, 3)
        assert.equal(expectOk(await admin.get("/admin/products")).length, 48)
        assert.equal(expectOk(await admin.get("/admin/categories")).length, 4)

        const unsupported = await admin.post("/admin/orders", { _id: 1, status: "done" })
        assert.equal(unsupported.json.error, "No data model")
    })
})
