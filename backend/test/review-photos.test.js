const { describe, test, before, after } = require("node:test")
const assert = require("node:assert/strict")
const fs = require("fs")
const path = require("path")
const { startTestServer } = require("./helpers/server")
const { createClient } = require("./helpers/client")
const { expectError, expectOk, checkoutData } = require("./helpers/assert")
const { REVIEW_PHOTOS_DIR } = require("../helpers/uploads")

let app
let guest

before(async () => {
    app = await startTestServer()
    guest = createClient(app.baseUrl)
})

after(async () => {
    await app.close()
})

const PNG_BYTES = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4])
const JPG_BYTES = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 0xff, 0xd9])
const WEBP_BYTES = Buffer.from([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50])

const makeFile = (bytes, type, name) => {
    const buffer = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes)
    if (typeof File === "function") return new File([buffer], name, { type })
    return new Blob([buffer], { type })
}

const buildReviewForm = ({ rating, text, keep_photos, photos = [] } = {}) => {
    const form = new FormData()
    if (rating !== undefined) form.append("rating", String(rating))
    if (text !== undefined) form.append("text", text)
    if (keep_photos !== undefined) form.append("keep_photos", JSON.stringify(keep_photos))
    for (const photo of photos) form.append("photos", photo)
    return form
}

const fetchStatic = (urlPath) => fetch(app.baseUrl + urlPath)

const uploadedFiles = () => fs.readdirSync(REVIEW_PHOTOS_DIR)

describe("review photos: upload, limits, editing and cleanup", () => {
    let demo
    let admin
    let createdPhotos = []

    before(async () => {
        await app.resetDatabase()
        await fs.promises.rm(REVIEW_PHOTOS_DIR, { recursive: true, force: true })
        await fs.promises.mkdir(REVIEW_PHOTOS_DIR, { recursive: true })

        demo = createClient(app.baseUrl)
        await demo.login("demo", "demo123")
        admin = createClient(app.baseUrl)
        await admin.login("admin", "admin123")

        // Демо покупает товар 3, чтобы получить право оставить отзыв с фото
        await demo.post("/basket/2/3", { product: 3, selected_count: 1 })
        expectOk(await demo.post("/orders", checkoutData({ customer_name: "Демо" })), 201)
    })

    test("seeded reviews expose photos and demo photos are served statically", async () => {
        const product1 = expectOk(await guest.get("/product/1/reviews"))
        const annaReview = product1.reviews.find((review) => review.author_name === "Анна")
        const demoReview = product1.reviews.find((review) => review.author_name === "Демо")
        assert.deepEqual(annaReview.photos, ["/uploads/seed/smartphone-desk.jpg"])
        assert.deepEqual(demoReview.photos, [])

        const product2 = expectOk(await guest.get("/product/2/reviews"))
        const headphonesReview = product2.reviews.find((review) => review.author_name === "Демо")
        assert.deepEqual(headphonesReview.photos, ["/uploads/seed/headphones-desk.jpg"])

        const res = await fetchStatic("/uploads/seed/smartphone-desk.jpg")
        assert.equal(res.status, 200)
        assert.match(res.headers.get("content-type") || "", /image\/jpeg/)
        const bytes = Buffer.from(await res.arrayBuffer())
        assert.ok(bytes.length > 1000)
        assert.equal(bytes[0], 0xff)
        assert.equal(bytes[1], 0xd8)

        const adminReviews = expectOk(await admin.get("/admin/reviews"))
        assert.ok(adminReviews.every((review) => Array.isArray(review.photos)))
        const adminAnna = adminReviews.find((review) => review._id === annaReview._id)
        assert.deepEqual(adminAnna.photos, ["/uploads/seed/smartphone-desk.jpg"])
    })

    test("upload validation rejects bad type, too many, too large files and rolls back files", async () => {
        const badType = await demo.postForm("/product/3/reviews", buildReviewForm({
            rating: 5,
            text: "GIF не принимаем",
            photos: [makeFile(PNG_BYTES, "image/gif", "anim.gif")]
        }))
        expectError(badType, 400, "Можно загрузить только JPG, PNG или WebP")

        const tooMany = await demo.postForm("/product/3/reviews", buildReviewForm({
            rating: 5,
            text: "Пять фото",
            photos: Array.from({ length: 5 }, (_, index) => makeFile(PNG_BYTES, "image/png", `p${index}.png`))
        }))
        expectError(tooMany, 400, "К отзыву можно прикрепить не больше 4 фото")

        const huge = Buffer.alloc(5 * 1024 * 1024 + 16, 1)
        const tooLarge = await demo.postForm("/product/3/reviews", buildReviewForm({
            rating: 5,
            text: "Слишком много",
            photos: [makeFile(huge, "image/jpeg", "huge.jpg")]
        }))
        expectError(tooLarge, 413, "Каждое фото должно быть не больше 5 МБ")

        // Подмена MIME: HTML-файл с заявленным image/png отклоняется по сигнатуре
        const fakeImage = await demo.postForm("/product/3/reviews", buildReviewForm({
            rating: 5,
            text: "Поддельное фото",
            photos: [makeFile(Buffer.from("<html><script>alert(1)</script></html>"), "image/png", "fake.png")]
        }))
        expectError(fakeImage, 400, "Можно загрузить только настоящие изображения JPG, PNG или WebP")

        // Ошибка валидации отзыва после загрузки файла не должна оставлять файл на диске
        const badRating = await demo.postForm("/product/3/reviews", buildReviewForm({
            rating: 6,
            text: "Плохая оценка",
            photos: [makeFile(PNG_BYTES, "image/png", "valid.png")]
        }))
        expectError(badRating, 400, "Оценка должна быть от 1 до 5")

        assert.deepEqual(uploadedFiles(), [], "rejected uploads must not leave files on disk")
        const bundle = expectOk(await guest.get("/product/3/reviews"))
        assert.equal(bundle.count, 0)
    })

    test("buyer creates a review with photos and receives public URLs", async () => {
        const form = buildReviewForm({
            rating: 5,
            text: "Пользуюсь месяц — часы отличные! Фото на руке и в коробке.",
            photos: [
                makeFile(PNG_BYTES, "image/png", "watch.png"),
                makeFile(JPG_BYTES, "image/jpeg", "box.jpg")
            ]
        })
        const bundle = expectOk(await demo.postForm("/product/3/reviews", form), 201)
        assert.equal(bundle.count, 1)
        assert.equal(bundle.average, 5)

        const review = bundle.reviews[0]
        assert.equal(review.author_name, "Демо")
        assert.equal(review.photos.length, 2)
        for (const photo of review.photos) {
            assert.match(photo, /^\/uploads\/reviews\/[^/]+\.(png|jpg)$/)
            assert.ok(fs.existsSync(path.join(REVIEW_PHOTOS_DIR, path.basename(photo))))
        }
        createdPhotos = review.photos

        const pngRes = await fetchStatic(createdPhotos[0])
        assert.equal(pngRes.status, 200)
        assert.match(pngRes.headers.get("content-type") || "", /image\/png/)
        assert.deepEqual(Buffer.from(await pngRes.arrayBuffer()), PNG_BYTES)

        const jpgRes = await fetchStatic(createdPhotos[1])
        assert.equal(jpgRes.status, 200)
        assert.match(jpgRes.headers.get("content-type") || "", /image\/jpeg/)

        const publicBundle = expectOk(await guest.get("/product/3/reviews"))
        assert.deepEqual(publicBundle.reviews[0].photos, createdPhotos)
        assert.equal(expectOk(await guest.get("/product/3")).rating_count, 1)
    })

    test("author edits review: keeps chosen photos, adds new ones and removes dropped files", async () => {
        const form = buildReviewForm({
            rating: 4,
            text: "Обновлённый отзыв: добавил фото ремешка.",
            keep_photos: [createdPhotos[0]],
            photos: [makeFile(WEBP_BYTES, "image/webp", "strap.webp")]
        })
        const bundle = expectOk(await demo.putForm("/product/3/reviews", form))
        const review = bundle.reviews[0]
        assert.equal(review.rating, 4)
        assert.equal(review.photos.length, 2)
        assert.equal(review.photos[0], createdPhotos[0])
        assert.match(review.photos[1], /^\/uploads\/reviews\/[^/]+\.webp$/)

        // Удалённое из отзыва фото исчезает с диска, оставшееся и новое доступны
        assert.equal((await fetchStatic(createdPhotos[1])).status, 404)
        assert.equal((await fetchStatic(review.photos[0])).status, 200)
        const webpRes = await fetchStatic(review.photos[1])
        assert.equal(webpRes.status, 200)
        assert.match(webpRes.headers.get("content-type") || "", /image\/webp/)

        // JSON-обновление без keep_photos сохраняет прежние фото (обратная совместимость)
        const jsonUpdate = expectOk(await demo.put("/product/3/reviews", {
            rating: 4,
            text: "Обновил только текст"
        }))
        assert.deepEqual(jsonUpdate.reviews[0].photos, review.photos)

        expectError(await demo.put("/product/3/reviews", {
            rating: 4,
            text: "Плохой список",
            keep_photos: "не-json"
        }), 400, "Некорректный список фото")

        // Убираем все оставшиеся фото
        const cleared = expectOk(await demo.putForm("/product/3/reviews", buildReviewForm({
            rating: 4,
            text: "Решил оставить отзыв без фото",
            keep_photos: []
        })))
        assert.deepEqual(cleared.reviews[0].photos, [])
        assert.equal((await fetchStatic(createdPhotos[0])).status, 404)
        assert.equal((await fetchStatic(review.photos[1])).status, 404)
        assert.deepEqual(uploadedFiles(), [])
    })

    test("server enforces four-photo limit when keeping existing photos and adding new ones", async () => {
        const threePhotos = expectOk(await demo.putForm("/product/3/reviews", buildReviewForm({
            rating: 5,
            text: "Три фото",
            photos: [
                makeFile(PNG_BYTES, "image/png", "1.png"),
                makeFile(PNG_BYTES, "image/png", "2.png"),
                makeFile(PNG_BYTES, "image/png", "3.png")
            ]
        })))
        const photos = threePhotos.reviews[0].photos
        assert.equal(photos.length, 3)
        assert.equal(uploadedFiles().length, 3)

        const tooMany = await demo.putForm("/product/3/reviews", buildReviewForm({
            rating: 5,
            text: "Пять фото",
            keep_photos: photos,
            photos: [
                makeFile(PNG_BYTES, "image/png", "4.png"),
                makeFile(PNG_BYTES, "image/png", "5.png")
            ]
        }))
        expectError(tooMany, 400, "К отзыву можно прикрепить не больше 4 фото")

        const after = expectOk(await guest.get("/product/3/reviews"))
        assert.deepEqual(after.reviews[0].photos, photos, "review photos must remain unchanged")
        assert.equal(uploadedFiles().length, 3, "rejected new files must be removed from disk")
    })

    test("deleting review removes uploaded photos but keeps seeded demo photos", async () => {
        const beforeDelete = expectOk(await guest.get("/product/3/reviews"))
        const reviewId = beforeDelete.reviews[0]._id
        const photos = beforeDelete.reviews[0].photos
        assert.equal(photos.length, 3)

        const bundle = expectOk(await demo.delete(`/product/3/reviews/${reviewId}`))
        assert.equal(bundle.count, 0)
        assert.equal(bundle.reviews.length, 0)
        for (const photo of photos) {
            assert.equal((await fetchStatic(photo)).status, 404)
        }
        assert.deepEqual(uploadedFiles(), [])

        // Демо-фото из seed не должны удаляться вместе с отзывом
        const product1 = expectOk(await guest.get("/product/1/reviews"))
        const annaReview = product1.reviews.find((review) => review.author_name === "Анна")
        const afterAdminDelete = expectOk(await admin.delete(`/admin/reviews/${annaReview._id}`))
        assert.ok(!afterAdminDelete.some((review) => review._id === annaReview._id))
        assert.equal((await fetchStatic("/uploads/seed/smartphone-desk.jpg")).status, 200)
    })

    test("deleting a product removes photos of its reviews", async () => {
        await demo.post("/basket/2/6", { product: 6, selected_count: 1 })
        expectOk(await demo.post("/orders", checkoutData({ customer_name: "Демо" })), 201)

        const bundle = expectOk(await demo.postForm("/product/6/reviews", buildReviewForm({
            rating: 5,
            text: "Аэрогриль отличный, фото прилагаю",
            photos: [makeFile(JPG_BYTES, "image/jpeg", "airfryer.jpg")]
        })), 201)
        const photo = bundle.reviews[0].photos[0]
        assert.equal((await fetchStatic(photo)).status, 200)

        expectOk(await admin.delete("/admin/products/6"))
        assert.equal((await fetchStatic(photo)).status, 404)
        assert.deepEqual(uploadedFiles(), [])
    })
})
