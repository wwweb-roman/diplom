const { describe, test, before, after } = require("node:test")
const assert = require("node:assert/strict")
const { startTestServer } = require("./helpers/server")
const { createClient } = require("./helpers/client")
const { expectError, expectOk, checkoutData, qtyByTitle } = require("./helpers/assert")

let app

before(async () => {
    app = await startTestServer()
})

after(async () => {
    await app.close()
})

describe("repeat order: add order items back to the basket", () => {
    let demo
    let anna
    let admin
    let order1

    before(async () => {
        await app.resetDatabase()
        demo = createClient(app.baseUrl)
        await demo.login("demo", "demo123")
        anna = createClient(app.baseUrl)
        await anna.login("anna", "anna123")
        admin = createClient(app.baseUrl)
        await admin.login("admin", "admin123")

        // заказ demo: бутылка x2 (1290) + кроссовки x2 (6366) = 15312
        await demo.post("/basket/2/12", { product: 12, selected_count: 2 })
        await demo.post("/basket/2/7", { product: 7, selected_count: 2 })
        order1 = expectOk(await demo.post("/orders", checkoutData({ customer_name: "Демо" })), 201)
        assert.equal(order1.total, 15312)
        assert.equal(order1.items.length, 2)
    })

    test("repeat requires authentication", async () => {
        const guest = createClient(app.baseUrl)
        expectError(await guest.post(`/orders/${order1._id}/repeat`), 401, "Unauthorized")
    })

    test("repeat adds all order items to an empty basket", async () => {
        const data = expectOk(await demo.post(`/orders/${order1._id}/repeat`))
        // позиции заказа идут в порядке id товара: кроссовки (7), затем бутылка (12)
        assert.deepEqual(data.added, ["Кроссовки Urban Run", "Бутылка для воды Aqua 750 мл"])
        assert.deepEqual(data.adjusted, [])
        assert.deepEqual(data.skipped, [])
        assert.equal(data.basket.products.length, 2)
        assert.equal(qtyByTitle(data.basket, "Бутылка"), 2)
        assert.equal(qtyByTitle(data.basket, "Кроссовки"), 2)

        const basket = expectOk(await demo.get("/basket/2"))
        assert.equal(qtyByTitle(basket, "Бутылка"), 2)
        assert.equal(qtyByTitle(basket, "Кроссовки"), 2)
    })

    test("repeat accumulates with items already in the basket", async () => {
        const data = expectOk(await demo.post(`/orders/${order1._id}/repeat`))
        assert.equal(qtyByTitle(data.basket, "Бутылка"), 4)
        assert.equal(qtyByTitle(data.basket, "Кроссовки"), 4)
        assert.equal(data.added.length, 2)
        assert.equal(data.adjusted.length, 0)
        assert.equal(data.skipped.length, 0)
    })

    test("repeat respects current stock and reports adjusted items", async () => {
        const products = expectOk(await admin.get("/admin/products"))
        const sneakers = products.find((product) => product._id === 7)
        expectOk(await admin.put("/admin/products", { ...sneakers, count: 5 }))

        // в корзине 4 пары, остаток 5 -> добавится только 1 из 2 заказанных
        const data = expectOk(await demo.post(`/orders/${order1._id}/repeat`))
        assert.equal(qtyByTitle(data.basket, "Кроссовки"), 5)
        assert.equal(qtyByTitle(data.basket, "Бутылка"), 6)
        assert.equal(data.added.length, 2)
        assert.deepEqual(data.adjusted, ["Кроссовки Urban Run"])
        assert.deepEqual(data.skipped, [])
    })

    test("items with exhausted stock are skipped while others are added", async () => {
        const data = expectOk(await demo.post(`/orders/${order1._id}/repeat`))
        assert.equal(qtyByTitle(data.basket, "Кроссовки"), 5)
        assert.equal(qtyByTitle(data.basket, "Бутылка"), 8)
        assert.deepEqual(data.added, ["Бутылка для воды Aqua 750 мл"])
        assert.deepEqual(data.adjusted, [])
        assert.deepEqual(data.skipped, ["Кроссовки Urban Run"])
    })

    test("deleted product is skipped using the order snapshot title", async () => {
        expectOk(await admin.delete("/admin/products/7"))

        const data = expectOk(await demo.post(`/orders/${order1._id}/repeat`))
        assert.deepEqual(data.added, ["Бутылка для воды Aqua 750 мл"])
        assert.deepEqual(data.skipped, ["Кроссовки Urban Run"])
        assert.equal(qtyByTitle(data.basket, "Бутылка"), 10)
        assert.ok(!data.basket.products.some((item) => item.product.title.includes("Кроссовки")))
    })

    test("another user's, missing or invalid order -> 404", async () => {
        expectError(await anna.post(`/orders/${order1._id}/repeat`), 404, "Заказ не найден")
        const annaBasket = expectOk(await anna.get("/basket/3"))
        assert.equal(annaBasket.products.length, 0, "other user's basket must not be touched")

        expectError(await demo.post("/orders/999999/repeat"), 404, "Заказ не найден")
        expectError(await demo.post("/orders/abc/repeat"), 404, "Заказ не найден")
    })

    test("cancelled order can be repeated and the original order stays unchanged", async () => {
        await anna.post("/basket/3/3", { product: 3, selected_count: 1 })
        const annaOrder = expectOk(await anna.post("/orders", checkoutData({ customer_name: "Анна" })), 201)
        expectOk(await admin.put("/admin/orders", { _id: annaOrder._id, status: "cancelled" }))

        const data = expectOk(await anna.post(`/orders/${annaOrder._id}/repeat`))
        assert.equal(data.added.length, 1)
        assert.equal(qtyByTitle(data.basket, "Умные часы"), 1)

        const orders = expectOk(await demo.get("/orders"))
        const original = orders.find((order) => order._id === order1._id)
        assert.equal(original.status, "new")
        assert.equal(original.total, 15312)
        assert.equal(original.items.length, 2)
    })
})
