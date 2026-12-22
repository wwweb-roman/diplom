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

describe("reviews: purchase requirement, validation and moderation", () => {
    let demo
    let admin
    let anna
    let createdReview

    before(async () => {
        await app.resetDatabase()
        demo = createClient(app.baseUrl)
        await demo.login("demo", "demo123")
        admin = createClient(app.baseUrl)
        await admin.login("admin", "admin123")
        anna = createClient(app.baseUrl)
        await anna.login("anna", "anna123")
    })

    test("public reviews list with summary for product 1", async () => {
        const data = expectOk(await guest.get("/product/1/reviews"))
        assert.equal(data.count, 2)
        assert.equal(data.average, 4.5)
        assert.equal(data.reviews.length, 2)
        assert.ok(data.reviews.every((review) =>
            typeof review._id === "number" &&
            typeof review.user === "number" &&
            review.author_name &&
            review.rating >= 1 && review.rating <= 5 &&
            typeof review.text === "string" &&
            review.createdAt
        ))
    })

    test("invalid product id in reviews URL -> 'Товар не найден'", async () => {
        const res = await guest.get("/product/abc/reviews")
        assert.equal(res.json.error, "Товар не найден")
        assert.equal(res.json.data, null)
    })

    test("review requires authentication and a non-cancelled purchase", async () => {
        expectError(await guest.post("/product/2/reviews", { rating: 5, text: "Без входа" }), 401, "Unauthorized")
        expectError(await demo.post("/product/2/reviews", { rating: 5, text: "Без покупки" }), 403, "Отзыв можно оставить только после покупки товара")
    })

    test("buyer can create a review and rating updates the product", async () => {
        await demo.post("/basket/2/3", { product: 3, selected_count: 1 })
        expectOk(await demo.post("/orders", checkoutData({ customer_name: "Демо" })), 201)

        const res = await demo.post("/product/3/reviews", { rating: 5, text: "Отличные часы, экран яркий!" })
        const bundle = expectOk(res, 201)
        assert.equal(bundle.count, 1)
        assert.equal(bundle.average, 5)
        assert.equal(bundle.reviews.length, 1)
        createdReview = bundle.reviews[0]
        assert.equal(createdReview.author_name, "Демо")
        assert.equal(createdReview.user, 2)
        assert.equal(createdReview.rating, 5)
        assert.equal(createdReview.text, "Отличные часы, экран яркий!")

        const product = expectOk(await guest.get("/product/3"))
        assert.equal(product.rating_average, 5)
        assert.equal(product.rating_count, 1)
    })

    test("second review by the same user -> 409", async () => {
        expectError(await demo.post("/product/3/reviews", { rating: 4, text: "Ещё один" }), 409, "Вы уже оставляли отзыв об этом товаре")
    })

    test("review validation rejects bad rating and too long text", async () => {
        expectError(await demo.put("/product/3/reviews", { rating: 6, text: "x" }), 400, "Оценка должна быть от 1 до 5")
        expectError(await demo.put("/product/3/reviews", { rating: 0, text: "x" }), 400, "Оценка должна быть от 1 до 5")
        expectError(await demo.put("/product/3/reviews", { rating: "abc", text: "x" }), 400, "Оценка должна быть от 1 до 5")
        expectError(await demo.put("/product/3/reviews", { rating: 5, text: "a".repeat(1001) }), 400, "Отзыв не длиннее 1000 символов")
    })

    test("author updates own review", async () => {
        const bundle = expectOk(await demo.put("/product/3/reviews", { rating: 4, text: "Обновлённый отзыв: экран яркий, но батарея могла бы быть ёмче." }))
        assert.equal(bundle.average, 4)
        assert.equal(bundle.reviews.length, 1)
        assert.equal(bundle.reviews[0].rating, 4)
        assert.ok(bundle.reviews[0].text.startsWith("Обновлённый отзыв"))

        expectError(await demo.put("/product/5/reviews", { rating: 5, text: "Нет отзыва" }), 404, "Отзыв не найден")
    })

    test("foreign review cannot be deleted by a regular user, but admin can", async () => {
        const product1 = expectOk(await guest.get("/product/1/reviews"))
        const annaReview = product1.reviews.find((review) => review.author_name === "Анна")
        assert.ok(annaReview)

        expectError(await demo.delete(`/product/1/reviews/${annaReview._id}`), 403, "Нет прав на удаление отзыва")

        const bundle = expectOk(await admin.delete(`/product/1/reviews/${annaReview._id}`))
        assert.equal(bundle.count, 1)
        assert.equal(bundle.average, 4)
        assert.equal(bundle.reviews.length, 1)

        const product = expectOk(await guest.get("/product/1"))
        assert.equal(product.rating_average, 4)
        assert.equal(product.rating_count, 1)
    })

    test("author deletes own review and rating resets", async () => {
        const bundle = expectOk(await demo.delete(`/product/3/reviews/${createdReview._id}`))
        assert.equal(bundle.count, 0)
        assert.equal(bundle.average, 0)
        assert.equal(bundle.reviews.length, 0)

        const product = expectOk(await guest.get("/product/3"))
        assert.equal(product.rating_average, 0)
        assert.equal(product.rating_count, 0)
    })

    test("cancelled order does not grant the right to review", async () => {
        await anna.post("/basket/3/3", { product: 3, selected_count: 1 })
        const order = expectOk(await anna.post("/orders", checkoutData({ customer_name: "Анна" })), 201)
        expectOk(await admin.put("/admin/orders", { _id: order._id, status: "cancelled" }))

        expectError(await anna.post("/product/3/reviews", { rating: 5, text: "После отмены заказа" }), 403, "Отзыв можно оставить только после покупки товара")
    })

    test("admin reviews list requires admin rights and hides nothing", async () => {
        const denied = await demo.get("/admin/reviews")
        assert.equal(denied.json.error, "Access denied")
        assert.ok(!denied.json.data)

        const reviews = expectOk(await admin.get("/admin/reviews"))
        assert.equal(reviews.length, 8)
        assert.ok(reviews.every((review) => review.product_title && review.author_name && review.rating))
    })

    test("admin can delete any review via admin route", async () => {
        const reviews = expectOk(await admin.get("/admin/reviews"))
        const afterDelete = expectOk(await admin.delete(`/admin/reviews/${reviews[0]._id}`))
        assert.equal(afterDelete.length, 7)

        const safe = expectOk(await admin.delete("/admin/reviews/999999"))
        assert.equal(safe.length, 7)
    })

    test("deleting a user keeps review with author_name, deleting a product cascades it", async () => {
        const created = expectOk(await admin.post("/admin/products", {
            title: "Временный товар",
            price: 500,
            image_url: "https://example.com/t.jpg",
            count: 3,
            category: 1,
            discount: 0,
            description: "",
            specs: []
        }))
        const tempProduct = created.find((product) => product.title === "Временный товар")

        const tmpUser = createClient(app.baseUrl)
        const user = expectOk(await tmpUser.register("Temp Reviewer", "tmpreviewer", "pass123"))
        await tmpUser.post(`/basket/${user._id}/${tempProduct._id}`, { product: tempProduct._id, selected_count: 1 })
        expectOk(await tmpUser.post("/orders", checkoutData({ customer_name: "Temp Reviewer" })), 201)

        const bundle = expectOk(await tmpUser.post(`/product/${tempProduct._id}/reviews`, { rating: 3, text: "Нормально" }), 201)
        assert.equal(bundle.reviews[0].author_name, "Temp Reviewer")
        const tempReviewId = bundle.reviews[0]._id

        const beforeDelete = expectOk(await admin.get("/admin/reviews"))
        assert.equal(beforeDelete.length, 8)
        assert.ok(beforeDelete.some((review) => review._id === tempReviewId && review.product_title === "Временный товар"))

        expectOk(await admin.delete(`/admin/users/${user._id}`))
        const orphan = expectOk(await admin.get("/admin/reviews")).find((review) => review._id === tempReviewId)
        assert.ok(orphan)
        assert.equal(orphan.user, null)
        assert.equal(orphan.author_name, "Temp Reviewer")

        expectOk(await admin.delete(`/admin/products/${tempProduct._id}`))
        const afterProductDelete = expectOk(await admin.get("/admin/reviews"))
        assert.ok(!afterProductDelete.some((review) => review._id === tempReviewId))
        assert.equal(afterProductDelete.length, 7)
    })
})
