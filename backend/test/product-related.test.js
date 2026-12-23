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

describe("product badges and similar products", () => {
    let admin

    before(async () => {
        await app.resetDatabase()
        admin = createClient(app.baseUrl)
        await admin.login("admin", "admin123")
    })

    test("fresh seeded catalog marks the three newest products as new, without hits", async () => {
        const catalog = expectOk(await guest.get("/products?limit_page=100"))
        assert.equal(catalog.total, 12)
        assert.ok(catalog.items.every((item) => Array.isArray(item.badges)))

        const byId = new Map(catalog.items.map((item) => [item._id, item.badges]))
        for (const id of [10, 11, 12]) {
            assert.deepEqual(byId.get(id), ["new"], `product ${id} must be new`)
        }
        for (const id of [1, 2, 3, 4, 5, 6, 7, 8, 9]) {
            assert.deepEqual(byId.get(id), [], `product ${id} has no badges yet`)
        }

        const product = expectOk(await guest.get("/product/12"))
        assert.deepEqual(product.badges, ["new"])
        assert.deepEqual(expectOk(await guest.get("/product/1")).badges, [])
    })

    test("related returns up to 4 similar products with same category first", async () => {
        const related = expectOk(await guest.get("/product/1/related"))
        assert.deepEqual(related.similar.map((item) => item._id), [2, 3, 4, 10])
        assert.deepEqual(related.bought_together, [], "no orders yet")

        assert.ok(related.similar.every((item) => item.title && item.price > 0 && item.category && typeof item.rating_average === "number" && Array.isArray(item.badges)))
        assert.ok(!related.similar.some((item) => item._id === 1), "current product must be excluded")
        assert.equal(new Set(related.similar.map((item) => item._id)).size, 4)

        const bottle = expectOk(await guest.get("/product/12/related"))
        assert.deepEqual(bottle.similar.map((item) => item._id), [10, 11, 4, 1])
        assert.deepEqual(bottle.similar.slice(0, 2).map((item) => item.category.title), ["sport", "sport"])
        assert.deepEqual(bottle.similar[0].badges, ["new"])

        const coffee = expectOk(await guest.get("/product/4/related"))
        assert.deepEqual(coffee.similar.map((item) => item._id), [5, 6, 10, 1])
    })

    test("related returns 404 for missing or invalid product id", async () => {
        expectError(await guest.get("/product/999999/related"), 404, "Товар не найден")
        expectError(await guest.get("/product/abc/related"), 404, "Товар не найден")
    })

    test("new badge follows the newest products when admin adds a product", async () => {
        const created = expectOk(await admin.post("/admin/products", {
            title: "Свежий товар",
            price: 1990,
            image_url: "https://example.com/fresh.jpg",
            count: 5,
            category: 1,
            discount: 0
        }))
        const fresh = created.find((product) => product.title === "Свежий товар")

        const catalog = expectOk(await guest.get("/products?limit_page=100"))
        const byId = new Map(catalog.items.map((item) => [item._id, item.badges]))
        assert.deepEqual(byId.get(fresh._id), ["new"])
        assert.deepEqual(byId.get(12), ["new"])
        assert.deepEqual(byId.get(11), ["new"])
        assert.deepEqual(byId.get(10), [], "product 10 is no longer in the three newest")

        const related = expectOk(await guest.get("/product/1/related"))
        assert.deepEqual(related.similar.map((item) => item._id), [2, 3, fresh._id, 4])

        expectOk(await admin.delete(`/admin/products/${fresh._id}`))
        assert.deepEqual(expectOk(await guest.get("/product/10")).badges, ["new"])
    })
})

describe("bought together and hit badges based on orders", () => {
    let admin
    let demo
    let anna
    let annaOrder

    before(async () => {
        await app.resetDatabase()
        admin = createClient(app.baseUrl)
        await admin.login("admin", "admin123")
        demo = createClient(app.baseUrl)
        await demo.login("demo", "demo123")
        anna = createClient(app.baseUrl)
        await anna.login("anna", "anna123")

        // demo: бутылка (12) + кроссовки (7)
        await demo.post("/basket/2/12", { product: 12, selected_count: 1 })
        await demo.post("/basket/2/7", { product: 7, selected_count: 1 })
        expectOk(await demo.post("/orders", checkoutData({ customer_name: "Демо" })), 201)

        // anna: бутылка (12) + кроссовки (7) + лампа (5)
        await anna.post("/basket/3/12", { product: 12, selected_count: 1 })
        await anna.post("/basket/3/7", { product: 7, selected_count: 1 })
        await anna.post("/basket/3/5", { product: 5, selected_count: 1 })
        annaOrder = expectOk(await anna.post("/orders", checkoutData({ customer_name: "Анна" })), 201)

        // demo: бутылка (12) + наушники (2)
        await demo.post("/basket/2/12", { product: 12, selected_count: 1 })
        await demo.post("/basket/2/2", { product: 2, selected_count: 1 })
        expectOk(await demo.post("/orders", checkoutData({ customer_name: "Демо" })), 201)
    })

    test("bought together lists co-purchased products by frequency", async () => {
        const related = expectOk(await guest.get("/product/12/related"))
        assert.deepEqual(related.bought_together.map((item) => item._id), [7, 2, 5])

        const sneakers = related.bought_together[0]
        assert.equal(sneakers.title, "Кроссовки Urban Run")
        assert.ok(sneakers.category && typeof sneakers.rating_average === "number" && Array.isArray(sneakers.badges))
        assert.ok(!related.bought_together.some((item) => item._id === 12), "current product must be excluded")

        const sneakersRelated = expectOk(await guest.get("/product/7/related"))
        assert.deepEqual(sneakersRelated.bought_together.map((item) => item._id), [12, 5])

        const noOrdersProduct = expectOk(await guest.get("/product/3/related"))
        assert.deepEqual(noOrdersProduct.bought_together, [])
    })

    test("hit badge marks the top three best sellers", async () => {
        // продано: бутылка — 3, кроссовки — 2, наушники и лампа — по 1
        assert.deepEqual(expectOk(await guest.get("/product/12")).badges, ["hit", "new"])
        assert.deepEqual(expectOk(await guest.get("/product/7")).badges, ["hit"])
        assert.deepEqual(expectOk(await guest.get("/product/2")).badges, ["hit"])
        assert.deepEqual(expectOk(await guest.get("/product/5")).badges, [])

        const catalog = expectOk(await guest.get("/products?limit_page=100"))
        const hitIds = catalog.items.filter((item) => item.badges.includes("hit")).map((item) => item._id).sort((a, b) => a - b)
        assert.deepEqual(hitIds, [2, 7, 12])

        const related = expectOk(await guest.get("/product/12/related"))
        assert.deepEqual(related.bought_together.find((item) => item._id === 7).badges, ["hit"])
        assert.deepEqual(related.bought_together.find((item) => item._id === 2).badges, ["hit"])
        assert.deepEqual(related.bought_together.find((item) => item._id === 5).badges, [])
    })

    test("cancelled orders are excluded from bought together and hit badges", async () => {
        expectOk(await admin.put("/admin/orders", { _id: annaOrder._id, status: "cancelled" }))

        const related = expectOk(await guest.get("/product/12/related"))
        assert.deepEqual(related.bought_together.map((item) => item._id), [2, 7], "lamp only came from the cancelled order")

        // после отмены продажи: бутылка — 2, кроссовки — 1, наушники — 1
        const catalog = expectOk(await guest.get("/products?limit_page=100"))
        const hitIds = catalog.items.filter((item) => item.badges.includes("hit")).map((item) => item._id).sort((a, b) => a - b)
        assert.deepEqual(hitIds, [2, 7, 12])
        assert.deepEqual(expectOk(await guest.get("/product/5")).badges, [])
    })
})
