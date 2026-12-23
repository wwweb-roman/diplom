const { describe, test, before, after } = require("node:test")
const assert = require("node:assert/strict")
const { startTestServer } = require("./helpers/server")
const { createClient } = require("./helpers/client")
const { expectError, expectOk } = require("./helpers/assert")

let app
let guest

before(async () => {
    app = await startTestServer()
    guest = createClient(app.baseUrl)
})

after(async () => {
    await app.close()
})

describe("review features: helpful votes, admin replies and seeded replies", () => {
    let admin
    let demo
    let anna
    let annaReview

    before(async () => {
        await app.resetDatabase()
        admin = createClient(app.baseUrl)
        await admin.login("admin", "admin123")
        demo = createClient(app.baseUrl)
        await demo.login("demo", "demo123")
        anna = createClient(app.baseUrl)
        await anna.login("anna", "anna123")

        const bundle = expectOk(await guest.get("/product/1/reviews"))
        annaReview = bundle.reviews.find((review) => review.author_name === "Анна")
    })

    test("public reviews expose reply, helpful counters and seeded admin replies", async () => {
        const bundle = expectOk(await guest.get("/product/1/reviews"))
        assert.ok(bundle.reviews.every((review) => (
            typeof review.helpful_count === "number" &&
            review.helpful_by_me === false &&
            typeof review.admin_reply === "string" &&
            "admin_reply_at" in review
        )))

        const seeded = bundle.reviews.find((review) => review.author_name === "Анна")
        assert.equal(seeded.admin_reply, "Спасибо за подробный отзыв! Рады, что смартфон понравился.")
        assert.ok(seeded.admin_reply_at)
        assert.equal(seeded.helpful_count, 0)

        const demoReview = bundle.reviews.find((review) => review.author_name === "Демо")
        assert.equal(demoReview.admin_reply, "")
        assert.equal(demoReview.admin_reply_at, null)

        // Гостю отметка «полезно» не положена, даже если он как-то передал cookie без входа
        expectError(await guest.post(`/product/1/reviews/${annaReview._id}/helpful`), 401, "Unauthorized")
    })

    test("authenticated users toggle helpful marks; own reviews cannot be marked", async () => {
        const marked = expectOk(await demo.post(`/product/1/reviews/${annaReview._id}/helpful`))
        let review = marked.reviews.find((item) => item._id === annaReview._id)
        assert.equal(review.helpful_count, 1)
        assert.equal(review.helpful_by_me, true)

        // Отметка другого пользователя увеличивает общий счётчик
        const adminMarked = expectOk(await admin.post(`/product/1/reviews/${annaReview._id}/helpful`))
        review = adminMarked.reviews.find((item) => item._id === annaReview._id)
        assert.equal(review.helpful_count, 2)
        assert.equal(review.helpful_by_me, true)

        // Гость видит счётчик, но не свою отметку; demo видит свою
        const guestBundle = expectOk(await guest.get("/product/1/reviews"))
        const guestReview = guestBundle.reviews.find((item) => item._id === annaReview._id)
        assert.equal(guestReview.helpful_count, 2)
        assert.equal(guestReview.helpful_by_me, false)

        const demoBundle = expectOk(await demo.get("/product/1/reviews"))
        assert.equal(demoBundle.reviews.find((item) => item._id === annaReview._id).helpful_by_me, true)
        const adminBundle = expectOk(await admin.get("/product/1/reviews"))
        assert.equal(adminBundle.reviews.find((item) => item._id === annaReview._id).helpful_by_me, true)

        // Свой отзыв отмечать нельзя
        const demoOwnReview = demoBundle.reviews.find((item) => item.author_name === "Демо")
        expectError(await demo.post(`/product/1/reviews/${demoOwnReview._id}/helpful`), 400, "Нельзя отметить свой отзыв полезным")

        // Повторный клик снимает отметку
        const unmarked = expectOk(await demo.post(`/product/1/reviews/${annaReview._id}/helpful`))
        review = unmarked.reviews.find((item) => item._id === annaReview._id)
        assert.equal(review.helpful_count, 1)
        assert.equal(review.helpful_by_me, false)

        expectError(await demo.post("/product/1/reviews/999999/helpful"), 404, "Отзыв не найден")
        expectError(await demo.post("/product/2/reviews/1/helpful"), 404, "Отзыв не найден")
    })

    test("admin can reply to a review, update the reply and clear it", async () => {
        const asDemo = await demo.put("/admin/reviews", { _id: annaReview._id, admin_reply: "Нельзя" })
        assert.equal(asDemo.json.error, "Access denied")

        const replyText = "Спасибо за отзыв! Ждём вас снова за покупками."
        const updated = expectOk(await admin.put("/admin/reviews", { _id: annaReview._id, admin_reply: `  ${replyText}  ` }))
        const inAdminList = updated.find((review) => review._id === annaReview._id)
        assert.equal(inAdminList.admin_reply, replyText)
        assert.ok(inAdminList.admin_reply_at)

        const publicBundle = expectOk(await guest.get("/product/1/reviews"))
        const publicReview = publicBundle.reviews.find((review) => review._id === annaReview._id)
        assert.equal(publicReview.admin_reply, replyText)
        assert.ok(publicReview.admin_reply_at)
        // Ответ магазина не меняет оценку и текст отзыва
        assert.equal(publicReview.rating, annaReview.rating)
        assert.equal(publicReview.text, annaReview.text)

        // Ответ можно изменить
        const changed = expectOk(await admin.put("/admin/reviews", { _id: annaReview._id, admin_reply: "Обновлённый ответ магазина." }))
        assert.equal(changed.find((review) => review._id === annaReview._id).admin_reply, "Обновлённый ответ магазина.")

        // Пустая строка убирает ответ
        const cleared = expectOk(await admin.put("/admin/reviews", { _id: annaReview._id, admin_reply: "   " }))
        const clearedReview = cleared.find((review) => review._id === annaReview._id)
        assert.equal(clearedReview.admin_reply, "")
        assert.equal(clearedReview.admin_reply_at, null)
    })

    test("admin reply validation rejects missing reviews and too long replies", async () => {
        expectError(await admin.put("/admin/reviews", { _id: 999999, admin_reply: "Нет отзыва" }), 404, "Отзыв не найден")
        expectError(await admin.put("/admin/reviews", { _id: "abc", admin_reply: "Нет отзыва" }), 404, "Отзыв не найден")
        expectError(await admin.put("/admin/reviews", { _id: annaReview._id, admin_reply: "a".repeat(1001) }), 400, "Ответ не длиннее 1000 символов")

        const bundle = expectOk(await guest.get("/product/1/reviews"))
        assert.equal(bundle.reviews.find((review) => review._id === annaReview._id).admin_reply, "")
    })
})
