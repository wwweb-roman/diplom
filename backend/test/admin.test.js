const { describe, test, before, after } = require("node:test")
const assert = require("node:assert/strict")
const { startTestServer } = require("./helpers/server")
const { createClient } = require("./helpers/client")
const { expectError, expectOk } = require("./helpers/assert")

let app

before(async () => {
    app = await startTestServer()
})

after(async () => {
    await app.close()
})

describe("admin: access control, products and categories", () => {
    let admin
    let demo

    before(async () => {
        await app.resetDatabase()
        admin = createClient(app.baseUrl)
        await admin.login("admin", "admin123")
        demo = createClient(app.baseUrl)
        await demo.login("demo", "demo123")
    })

    test("admin routes are closed for guests and regular users", async () => {
        const guest = createClient(app.baseUrl)
        expectError(await guest.get("/admin/products"), 401, "Unauthorized")

        for (const urlPath of ["/admin/users", "/admin/products", "/admin/categories", "/admin/orders", "/admin/reviews", "/admin/overview"]) {
            const res = await demo.get(urlPath)
            assert.equal(res.json.error, "Access denied", urlPath)
            assert.ok(!res.json.data, urlPath)
        }

        assert.equal((await demo.post("/admin/products", { title: "x" })).json.error, "Access denied")
        assert.equal((await demo.put("/admin/products", { _id: 1 })).json.error, "Access denied")
        assert.equal((await demo.delete("/admin/products/1")).json.error, "Access denied")
        assert.equal((await demo.post("/admin/categories", { title: "x", name: "x" })).json.error, "Access denied")
    })

    test("seeded categories and products are listed", async () => {
        const categories = expectOk(await admin.get("/admin/categories"))
        assert.deepEqual(categories.map((category) => [category._id, category.title, category.name]), [
            [1, "electronics", "Электроника"],
            [2, "home", "Дом и кухня"],
            [3, "clothes", "Одежда и обувь"],
            [4, "sport", "Спорт и отдых"],
            [5, "books", "Книги и хобби"],
            [6, "beauty", "Красота и здоровье"],
            [7, "kids", "Детские товары"],
            [8, "pets", "Зоотовары"]
        ])

        const products = expectOk(await admin.get("/admin/products"))
        assert.equal(products.length, 96)
        assert.ok(products.every((product) => typeof product.title === "string" && product.price >= 0))
    })

    test("categories can be created, renamed and deleted", async () => {
        const created = expectOk(await admin.post("/admin/categories", { title: "garden", name: "Сад и огород" }))
        assert.equal(created.length, 9)
        const garden = created.find((category) => category.title === "garden")
        assert.ok(garden)

        const renamed = expectOk(await admin.put("/admin/categories", { ...garden, name: "Сад и дача" }))
        assert.equal(renamed.find((category) => category._id === garden._id).name, "Сад и дача")

        const deleted = expectOk(await admin.delete(`/admin/categories/${garden._id}`))
        assert.equal(deleted.length, 8)
        assert.ok(!deleted.some((category) => category._id === garden._id))
    })

    test("category with products cannot be deleted and duplicates are rejected", async () => {
        const withProducts = await admin.delete("/admin/categories/1")
        assert.equal(withProducts.json.error, "Cannot delete a category that still has products")
        assert.equal(withProducts.json.data, null)
        assert.equal(expectOk(await admin.get("/admin/categories")).length, 8)

        const duplicate = await admin.post("/admin/categories", { title: "electronics", name: "Дубликат" })
        assert.ok(duplicate.json.error)
        assert.equal(duplicate.json.data, null)
    })

    test("product can be created, updated and deleted", async () => {
        const created = expectOk(await admin.post("/admin/products", {
            title: "Товар для админки",
            price: 1000,
            image_url: "https://example.com/admin.jpg",
            count: 5,
            category: 1,
            discount: 5,
            description: "Описание для проверки",
            specs: [{ name: "Цвет", value: "зелёный" }]
        }))
        assert.equal(created.length, 97)
        const product = created.find((item) => item.title === "Товар для админки")
        assert.ok(product)
        assert.equal(product.category, 1)
        assert.equal(product.count, 5)
        assert.equal(product.discount, 5)

        const search = expectOk(await demo.get(`/products?limit_page=50&query_text=${encodeURIComponent("Товар для админки")}&page=1&price_find=more&selected_category=all`))
        assert.equal(search.total, 1)
        assert.equal(search.items[0]._id, product._id)

        const updated = expectOk(await admin.put("/admin/products", {
            ...product,
            title: "Товар для админки (обновлён)",
            price: 2000,
            count: 7,
            category: 2,
            discount: 10,
            description: "Новое описание",
            specs: [{ name: "Вес", value: "1 кг" }]
        }))
        const updatedProduct = updated.find((item) => item._id === product._id)
        assert.equal(updatedProduct.title, "Товар для админки (обновлён)")

        const page = expectOk(await demo.get(`/product/${product._id}`))
        assert.equal(page.title, "Товар для админки (обновлён)")
        assert.equal(page.price, 2000)
        assert.equal(page.count, 7)
        assert.equal(page.discount, 10)
        assert.equal(page.category.title, "home")
        assert.equal(page.description, "Новое описание")
        assert.deepEqual(page.specs, [{ name: "Вес", value: "1 кг" }])

        const deleted = expectOk(await admin.delete(`/admin/products/${product._id}`))
        assert.equal(deleted.length, 96)
        assert.ok(!deleted.some((item) => item._id === product._id))

        const gone = await demo.get(`/product/${product._id}`)
        assert.equal(gone.json.data, null)
    })

    test("invalid product payload returns an error instead of crashing", async () => {
        const res = await admin.post("/admin/products", { title: "x" })
        assert.equal(res.status, 200)
        assert.ok(res.json.error)
        assert.equal(res.json.data, null)
    })
})
