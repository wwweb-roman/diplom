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

describe("home collections: public banners and admin management", () => {
    let admin
    let demo

    before(async () => {
        await app.resetDatabase()
        admin = createClient(app.baseUrl)
        await admin.login("admin", "admin123")
        demo = createClient(app.baseUrl)
        await demo.login("demo", "demo123")
    })

    test("public collections return four seeded banners with counts and previews", async () => {
        const collections = expectOk(await guest.get("/collections"))
        assert.equal(collections.length, 4)
        assert.deepEqual(collections.map((item) => item.title), [
            "Хиты продаж",
            "Новинки",
            "Скидки недели",
            "Товары до 2 000 ₽"
        ])
        assert.deepEqual(collections.map((item) => item.rule), ["hit", "new", "discounted", "price_max"])
        assert.equal(collections[3].filter_value, 2000)

        for (const collection of collections) {
            assert.equal(collection.is_active, true)
            assert.ok(collection.products_count > 0)
            assert.equal(collection.preview_products.length, 3)
            for (const product of collection.preview_products) {
                assert.equal(typeof product._id, "number")
                assert.ok(product.title)
                assert.match(product.image_url, /^\/products\/.+\.svg$/)
            }
        }

        // Новинки — три самых новых товара, скидки — с максимальным процентом
        assert.deepEqual(collections[1].preview_products.map((p) => p._id), [96, 95, 94])
        assert.deepEqual(collections[2].preview_products.map((p) => p._id), [6, 4, 16])

        // Количество товаров до 2 000 ₽ совпадает с фильтром каталога
        const cheap = expectOk(await guest.get("/products?price_max=2000&limit_page=100"))
        assert.equal(collections[3].products_count, cheap.total)
    })

    test("hits preview follows best-selling products of non-cancelled orders", async () => {
        await demo.post("/basket/2/12", { product: 12, selected_count: 2 })
        await demo.post("/basket/2/7", { product: 7, selected_count: 1 })
        expectOk(await demo.post("/orders", checkoutData({ customer_name: "Демо" })), 201)

        const collections = expectOk(await guest.get("/collections"))
        const hits = collections.find((item) => item.rule === "hit")
        assert.deepEqual(hits.preview_products.slice(0, 2).map((product) => product._id), [12, 7])
        assert.equal(hits.products_count, 96)
    })

    test("admin collections routes are closed for guests and regular users", async () => {
        expectError(await guest.get("/admin/collections"), 401, "Unauthorized")
        const asDemoList = await demo.get("/admin/collections")
        assert.equal(asDemoList.json.error, "Access denied")
        const asDemoCreate = await demo.post("/admin/collections", { title: "Чужая подборка", rule: "new" })
        assert.equal(asDemoCreate.json.error, "Access denied")
        const asDemoUpdate = await demo.put("/admin/collections", { _id: 1, title: "Чужая", rule: "new" })
        assert.equal(asDemoUpdate.json.error, "Access denied")
        const asDemoDelete = await demo.delete("/admin/collections/1")
        assert.equal(asDemoDelete.json.error, "Access denied")
    })

    test("admin can create, update, disable and delete a collection", async () => {
        const before = expectOk(await admin.get("/admin/collections"))
        assert.equal(before.length, 4)

        const created = expectOk(await admin.post("/admin/collections", {
            title: "Для спорта",
            subtitle: "Всё для активного отдыха",
            badge_text: "Спорт",
            rule: "discounted",
            filter_value: 999,
            is_active: true,
            sort_order: 5
        }))
        assert.equal(created.length, 5)
        const sports = created.find((item) => item.title === "Для спорта")
        assert.ok(sports)
        assert.equal(sports.filter_value, null, "filter_value is ignored for non-price rules")
        assert.equal(sports.products_count, 69)
        assert.equal(sports.preview_products.length, 3)
        assert.equal(created[4]._id, sports._id, "new collection goes last by sort_order")

        assert.equal(expectOk(await guest.get("/collections")).length, 5)

        const updated = expectOk(await admin.put("/admin/collections", {
            ...sports,
            title: "Товары до 3 000 ₽",
            subtitle: "Обновлённая подборка",
            rule: "price_max",
            filter_value: 3000,
            is_active: false
        }))
        const budget = updated.find((item) => item._id === sports._id)
        assert.equal(budget.title, "Товары до 3 000 ₽")
        assert.equal(budget.rule, "price_max")
        assert.equal(budget.filter_value, 3000)
        assert.equal(budget.is_active, false)
        const cheap3000 = expectOk(await guest.get("/products?price_max=3000&limit_page=100"))
        assert.equal(budget.products_count, cheap3000.total)

        // Выключенная подборка не показывается на главной, но видна в админке
        const publicList = expectOk(await guest.get("/collections"))
        assert.equal(publicList.length, 4)
        assert.ok(!publicList.some((item) => item._id === sports._id))

        // Включаем обратно и меняем порядок
        expectOk(await admin.put("/admin/collections", {
            ...budget,
            title: "Бюджетные товары",
            is_active: true,
            sort_order: 0
        }))
        const publicAgain = expectOk(await guest.get("/collections"))
        assert.equal(publicAgain.length, 5)
        assert.equal(publicAgain[0].title, "Бюджетные товары")

        const deleted = expectOk(await admin.delete(`/admin/collections/${sports._id}`))
        assert.equal(deleted.length, 4)
        assert.ok(!deleted.some((item) => item._id === sports._id))
        assert.equal(expectOk(await guest.get("/collections")).length, 4)

        // Удаление несуществующей подборки не ломает список
        const safe = expectOk(await admin.delete("/admin/collections/999999"))
        assert.equal(safe.length, 4)
    })

    test("collection validation rejects invalid fields", async () => {
        expectError(await admin.post("/admin/collections", { title: "A", rule: "new" }), 400, "Название подборки должно быть от 2 до 100 символов")
        expectError(await admin.post("/admin/collections", { title: "Без правила" }), 400, "Недопустимое правило подборки")
        expectError(await admin.post("/admin/collections", { title: "Цена без значения", rule: "price_max" }), 400, "Укажите максимальную цену целым числом больше нуля")
        expectError(await admin.post("/admin/collections", { title: "Цена ноль", rule: "price_max", filter_value: 0 }), 400, "Укажите максимальную цену целым числом больше нуля")
        expectError(await admin.post("/admin/collections", { title: "Длинный подзаголовок", rule: "new", subtitle: "a".repeat(201) }), 400, "Подзаголовок не длиннее 200 символов")
        expectError(await admin.post("/admin/collections", { title: "Длинный бейдж", rule: "new", badge_text: "a".repeat(41) }), 400, "Текст бейджа не длиннее 40 символов")
        expectError(await admin.post("/admin/collections", { title: "Плохой порядок", rule: "new", sort_order: -1 }), 400, "Порядок сортировки — целое число от 0 до 1000")
        expectError(await admin.put("/admin/collections", { _id: 999999, title: "Нет такой", rule: "new" }), 404, "Подборка не найдена")

        const list = expectOk(await admin.get("/admin/collections"))
        assert.equal(list.length, 4)
    })
})
