const { describe, test, before, after } = require("node:test")
const assert = require("node:assert/strict")
const { startTestServer } = require("./helpers/server")
const { pool } = require("../db")
const { createClient } = require("./helpers/client")
const { expectError, expectOk } = require("./helpers/assert")

let app

before(async () => {
    app = await startTestServer()
})

after(async () => {
    await app.close()
})

describe("basket: ownership and item operations", () => {
    let admin
    let user
    let userId

    before(async () => {
        await app.resetDatabase()
        admin = createClient(app.baseUrl)
        await admin.login("admin", "admin123")
        user = createClient(app.baseUrl)
        userId = expectOk(await user.register("Order User", "orderuser", "pass123"))._id
    })

    test("another user's basket is not accessible (IDOR protection)", async () => {
        expectError(await user.get("/basket/1"), 403, "Access denied")
        expectError(await user.post("/basket/1/1", { product: 1, selected_count: 1 }), 403, "Access denied")
        expectError(await user.put("/basket/1/1/selected_count", { selected_count: 2 }), 403, "Access denied")
        expectError(await user.delete("/basket/1/1"), 403, "Access denied")
        expectError(await admin.get(`/basket/${userId}`), 403, "Access denied")
    })

    test("owner starts with an empty basket", async () => {
        const basket = expectOk(await user.get(`/basket/${userId}`))
        assert.equal(basket.user, userId)
        assert.deepEqual(basket.products, [])
    })

    test("owner adds a product and the quantity accumulates", async () => {
        const added = expectOk(await user.post(`/basket/${userId}/1`, { product: 1, selected_count: 2 }))
        assert.equal(added.products.length, 1)
        assert.equal(added.products[0].selected_count, 2)
        assert.equal(added.products[0].product.title, "Смартфон Nova")
        assert.equal(added.products[0].product.category.title, "electronics")

        const again = expectOk(await user.post(`/basket/${userId}/1`, { product: 1, selected_count: 1 }))
        assert.equal(again.products[0].selected_count, 3)
    })

    test("adding a non-existent product is rejected; zero count falls back to 1", async () => {
        const missing = await user.post(`/basket/${userId}/999999`, { product: 999999, selected_count: 1 })
        assert.equal(missing.json.error, "Product not found")
        assert.equal(missing.json.data, null)

        const zero = expectOk(await user.post(`/basket/${userId}/2`, { product: 2, selected_count: 0 }))
        const headphones = zero.products.find((item) => item.product._id === 2)
        assert.equal(headphones.selected_count, 1)

        const cleaned = expectOk(await user.delete(`/basket/${userId}/2`))
        assert.equal(cleaned.products.length, 1)
    })

    test("owner updates quantity, zero is rejected, product is removed", async () => {
        const updated = expectOk(await user.put(`/basket/${userId}/1/selected_count`, { selected_count: 4 }))
        assert.equal(updated.products[0].selected_count, 4)

        const zero = await user.put(`/basket/${userId}/1/selected_count`, { selected_count: 0 })
        assert.equal(zero.json.error, "Selected count must be at least 1")

        const removed = expectOk(await user.delete(`/basket/${userId}/1`))
        assert.equal(removed.products.length, 0)
    })
})

describe("favorites: list, toggling, isolation and cascades", () => {
    let admin
    let demo
    let anna

    before(async () => {
        await app.resetDatabase()
        admin = createClient(app.baseUrl)
        await admin.login("admin", "admin123")
        demo = createClient(app.baseUrl)
        await demo.login("demo", "demo123")
        anna = createClient(app.baseUrl)
        await anna.login("anna", "anna123")
    })

    test("favorites require authentication", async () => {
        const guest = createClient(app.baseUrl)
        expectError(await guest.get("/favorites"), 401, "Unauthorized")
    })

    test("demo has two seeded favorites with populated products", async () => {
        const favorites = expectOk(await demo.get("/favorites"))
        assert.equal(favorites.ids.length, 2)
        assert.deepEqual([...favorites.ids].sort((a, b) => a - b), [3, 5])
        assert.equal(favorites.ids.join(","), favorites.products.map((p) => p._id).join(","))
        assert.deepEqual(
            favorites.products.map((p) => p.title).sort(),
            ["Настольная лампа Lumen", "Умные часы Pulse S2"]
        )
        assert.ok(favorites.products.every((p) => p.category && typeof p.rating_average === "number" && typeof p.rating_count === "number"))
    })

    test("adding a favorite puts it first and is idempotent", async () => {
        const added = expectOk(await demo.post("/favorites/1"), 201)
        assert.equal(added.ids.length, 3)
        assert.ok(added.ids.includes(1))

        const favorites = expectOk(await demo.get("/favorites"))
        assert.equal(favorites.ids[0], 1)
        assert.equal(favorites.products[0].title, "Смартфон Nova")

        const again = expectOk(await demo.post("/favorites/1"), 201)
        assert.equal(again.ids.length, 3)
    })

    test("adding a missing or invalid product -> 404", async () => {
        expectError(await demo.post("/favorites/999999"), 404, "Товар не найден")
        expectError(await demo.post("/favorites/abc"), 404, "Товар не найден")
    })

    test("removing a favorite is safe for absent and invalid ids", async () => {
        const removed = expectOk(await demo.delete("/favorites/5"))
        assert.equal(removed.ids.length, 2)
        assert.ok(!removed.ids.includes(5))

        assert.equal(expectOk(await demo.delete("/favorites/5")).ids.length, 2)
        assert.equal(expectOk(await demo.delete("/favorites/abc")).ids.length, 2)
    })

    test("favorites are isolated between users", async () => {
        const initial = expectOk(await anna.get("/favorites"))
        assert.deepEqual(initial.ids, [])
        assert.deepEqual(initial.products, [])

        const added = expectOk(await anna.post("/favorites/1"), 201)
        assert.deepEqual(added.ids, [1])

        const demoFavorites = expectOk(await demo.get("/favorites"))
        assert.equal(demoFavorites.ids.length, 2)
        assert.ok(demoFavorites.ids.includes(1) && demoFavorites.ids.includes(3))

        assert.deepEqual(expectOk(await anna.delete("/favorites/1")).ids, [])
    })

    test("deleting a product removes it from favorites (cascade)", async () => {
        const created = expectOk(await admin.post("/admin/products", {
            title: "Товар для избранного",
            price: 100,
            image_url: "https://example.com/f.jpg",
            count: 1,
            category: 1,
            discount: 0,
            description: "",
            specs: []
        }))
        const tempProduct = created.find((product) => product.title === "Товар для избранного")

        const added = expectOk(await demo.post(`/favorites/${tempProduct._id}`), 201)
        assert.equal(added.ids.length, 3)
        assert.ok(added.ids.includes(tempProduct._id))

        expectOk(await admin.delete(`/admin/products/${tempProduct._id}`))
        const favorites = expectOk(await demo.get("/favorites"))
        assert.equal(favorites.ids.length, 2)
        assert.ok(!favorites.ids.includes(tempProduct._id))
    })

    test("deleting a user removes their favorites (cascade)", async () => {
        const tmpUser = createClient(app.baseUrl)
        const user = expectOk(await tmpUser.register("Temp Favorite", "tmpfav", "pass123"))
        expectOk(await tmpUser.post("/favorites/2"), 201)
        assert.deepEqual(expectOk(await tmpUser.get("/favorites")).ids, [2])

        expectOk(await admin.delete(`/admin/users/${user._id}`))

        const { rows } = await pool.query("SELECT COUNT(*)::int AS count FROM favorites WHERE user_id = $1", [user._id])
        assert.equal(rows[0].count, 0)
    })
})
