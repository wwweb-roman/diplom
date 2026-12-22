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

describe("promo codes: validation, checkout and admin", () => {
    let admin
    let demo
    let anna
    let order1
    let order2
    let oncePromo
    let onceOrder

    before(async () => {
        await app.resetDatabase()
        admin = createClient(app.baseUrl)
        await admin.login("admin", "admin123")
        demo = createClient(app.baseUrl)
        await demo.login("demo", "demo123")
        anna = createClient(app.baseUrl)
        await anna.login("anna", "anna123")
    })

    test("promo endpoints require authentication and admin rights", async () => {
        expectError(await guest.post("/promo-codes/validate", { code: "SALE10", items_total: 1000 }), 401, "Unauthorized")
        expectError(await guest.get("/admin/promo-codes"), 401, "Unauthorized")

        for (const action of [
            () => demo.get("/admin/promo-codes"),
            () => demo.post("/admin/promo-codes", { code: "HACK10", discount_percent: 10 }),
            () => demo.put("/admin/promo-codes", { _id: 1, code: "HACK10", discount_percent: 10 }),
            () => demo.delete("/admin/promo-codes/1")
        ]) {
            const res = await action()
            assert.equal(res.json.error, "Access denied")
            assert.ok(!res.json.data)
        }
    })

    test("admin sees seeded promo codes newest first", async () => {
        const promos = expectOk(await admin.get("/admin/promo-codes"))
        assert.equal(promos.length, 4)
        assert.deepEqual(promos.map((promo) => promo.code), ["OLD5", "SPRING15", "HIT20", "SALE10"])

        const sale10 = promos.find((promo) => promo.code === "SALE10")
        assert.equal(sale10.discount_percent, 10)
        assert.equal(sale10.min_order_total, 0)
        assert.equal(sale10.max_uses, null)
        assert.equal(sale10.used_count, 0)
        assert.equal(sale10.is_active, true)
        assert.equal(sale10.expires_at, null)

        const hit20 = promos.find((promo) => promo.code === "HIT20")
        assert.equal(hit20.discount_percent, 20)
        assert.equal(hit20.min_order_total, 5000)
        assert.equal(hit20.max_uses, 3)

        assert.equal(promos.find((promo) => promo.code === "SPRING15").expires_at, "2025-06-01")
        assert.equal(promos.find((promo) => promo.code === "OLD5").is_active, false)
    })

    test("validate endpoint checks input, code existence and state", async () => {
        expectError(await demo.post("/promo-codes/validate", { code: "", items_total: 1000 }), 400, "Введите промокод")
        expectError(await demo.post("/promo-codes/validate", { code: "   ", items_total: 1000 }), 400, "Введите промокод")
        expectError(await demo.post("/promo-codes/validate", { code: "NOPE", items_total: 1000 }), 404, "Промокод не найден")
        expectError(await demo.post("/promo-codes/validate", { code: "SALE10", items_total: -1 }), 400, "Некорректная сумма заказа")
        expectError(await demo.post("/promo-codes/validate", { code: "SALE10", items_total: "abc" }), 400, "Некорректная сумма заказа")

        const sale = expectOk(await demo.post("/promo-codes/validate", { code: "SALE10", items_total: 10000 }))
        assert.deepEqual(sale, {
            code: "SALE10",
            discount_percent: 10,
            min_order_total: 0,
            discount_amount: 1000,
            items_total: 10000,
            total: 9000
        })

        const lower = expectOk(await demo.post("/promo-codes/validate", { code: "  sale10 ", items_total: 12345 }))
        assert.equal(lower.code, "SALE10")
        assert.equal(lower.discount_amount, 1234)
        assert.equal(lower.total, 11111)
    })

    test("validate endpoint enforces min sum, expiry and activity", async () => {
        expectError(
            await demo.post("/promo-codes/validate", { code: "HIT20", items_total: 4999 }),
            400,
            /Промокод действует при сумме товаров от 5\s000\s₽/
        )
        const hit = expectOk(await demo.post("/promo-codes/validate", { code: "HIT20", items_total: 5000 }))
        assert.equal(hit.discount_amount, 1000)
        assert.equal(hit.total, 4000)

        expectError(await demo.post("/promo-codes/validate", { code: "OLD5", items_total: 10000 }), 400, "Промокод неактивен")
        expectError(await demo.post("/promo-codes/validate", { code: "SPRING15", items_total: 10000 }), 400, "Срок действия промокода истёк")
    })

    test("checkout applies promo code and stores the discount", async () => {
        // смартфон 49491 + бутылка 1290 = 50781, SALE10: 5078.1 -> 5078
        await demo.post("/basket/2/1", { product: 1, selected_count: 1 })
        await demo.post("/basket/2/12", { product: 12, selected_count: 1 })
        order1 = expectOk(await demo.post("/orders", checkoutData({ customer_name: "Демо", promo_code: "sale10" })), 201)

        assert.equal(order1.promo_code, "SALE10")
        assert.equal(order1.promo_discount, 5078)
        assert.equal(order1.items_total, 50781)
        assert.equal(order1.delivery_cost, 0)
        assert.equal(order1.total, 45703)

        assert.equal(expectOk(await guest.get("/product/1")).count, 23)
        assert.equal(expectOk(await guest.get("/product/12")).count, 79)
        assert.equal(expectOk(await demo.get("/basket/2")).products.length, 0)

        const myOrders = expectOk(await demo.get("/orders"))
        assert.equal(myOrders[0].promo_code, "SALE10")
        assert.equal(myOrders[0].promo_discount, 5078)

        const adminOrders = expectOk(await admin.get("/admin/orders"))
        assert.equal(adminOrders.find((order) => order._id === order1._id).promo_code, "SALE10")
    })

    test("promo discount reduces items only, delivery is counted from items total", async () => {
        // бутылка x4 = 5160: HIT20 (-1032), курьер 499 (5160 < 10000) -> 4627
        await demo.post("/basket/2/12", { product: 12, selected_count: 4 })
        order2 = expectOk(await demo.post("/orders", checkoutData({
            customer_name: "Демо",
            delivery_method: "courier",
            city: "Казань",
            address: "ул. Баумана, 10",
            promo_code: "HIT20"
        })), 201)

        assert.equal(order2.promo_code, "HIT20")
        assert.equal(order2.promo_discount, 1032)
        assert.equal(order2.items_total, 5160)
        assert.equal(order2.delivery_cost, 499)
        assert.equal(order2.total, 4627)
        assert.equal(expectOk(await guest.get("/product/12")).count, 75)

        const promos = expectOk(await admin.get("/admin/promo-codes"))
        assert.equal(promos.find((promo) => promo.code === "HIT20").used_count, 1)
    })

    test("invalid promo code rejects the order without side effects", async () => {
        await anna.post("/basket/3/12", { product: 12, selected_count: 1 })

        expectError(await anna.post("/orders", checkoutData({ customer_name: "Анна", promo_code: "NOPE" })), 404, "Промокод не найден")
        expectError(await anna.post("/orders", checkoutData({ customer_name: "Анна", promo_code: "OLD5" })), 400, "Промокод неактивен")
        expectError(await anna.post("/orders", checkoutData({ customer_name: "Анна", promo_code: "SPRING15" })), 400, "Срок действия промокода истёк")
        expectError(
            await anna.post("/orders", checkoutData({ customer_name: "Анна", promo_code: "HIT20" })),
            400,
            /Промокод действует при сумме товаров от 5\s000\s₽/
        )

        assert.deepEqual(expectOk(await anna.get("/orders")), [])
        assert.equal(expectOk(await anna.get("/basket/3")).products.length, 1)
        assert.equal(expectOk(await guest.get("/product/12")).count, 75)
    })

    test("order without promo code keeps empty promo fields", async () => {
        const order = expectOk(await anna.post("/orders", checkoutData({ customer_name: "Анна" })), 201)
        assert.equal(order.promo_code, "")
        assert.equal(order.promo_discount, 0)
        assert.equal(order.items_total, 1290)
        assert.equal(order.total, 1290)
        assert.equal(expectOk(await guest.get("/product/12")).count, 74)
    })

    test("usage limit blocks further orders and cancellation returns the use", async () => {
        const created = expectOk(await admin.post("/admin/promo-codes", {
            code: "once",
            discount_percent: 50,
            min_order_total: 0,
            max_uses: 1,
            is_active: true,
            expires_at: ""
        }))
        assert.equal(created.length, 5)
        oncePromo = created.find((promo) => promo.code === "ONCE")
        assert.ok(oncePromo)
        assert.equal(oncePromo.max_uses, 1)
        assert.equal(oncePromo.used_count, 0)
        assert.equal(oncePromo.expires_at, null)

        // demo: бутылка x2 = 2580 -> ONCE -1290 -> 1290
        await demo.post("/basket/2/12", { product: 12, selected_count: 2 })
        onceOrder = expectOk(await demo.post("/orders", checkoutData({ customer_name: "Демо", promo_code: "ONCE" })), 201)
        assert.equal(onceOrder.promo_discount, 1290)
        assert.equal(onceOrder.total, 1290)
        assert.equal(expectOk(await guest.get("/product/12")).count, 72)

        const afterUse = expectOk(await admin.get("/admin/promo-codes")).find((promo) => promo.code === "ONCE")
        assert.equal(afterUse.used_count, 1)

        expectError(
            await demo.post("/promo-codes/validate", { code: "ONCE", items_total: 2500 }),
            400,
            "Промокод больше не действует: лимит использований исчерпан"
        )

        const demoOrdersBefore = expectOk(await demo.get("/orders")).length
        await demo.post("/basket/2/12", { product: 12, selected_count: 1 })
        expectError(
            await demo.post("/orders", checkoutData({ customer_name: "Демо", promo_code: "ONCE" })),
            400,
            "Промокод больше не действует: лимит использований исчерпан"
        )
        assert.equal(expectOk(await demo.get("/orders")).length, demoOrdersBefore)
        assert.equal(expectOk(await demo.get("/basket/2")).products.length, 1)
        assert.equal(expectOk(await guest.get("/product/12")).count, 72)

        // отмена заказа возвращает использование промокода и остаток
        expectOk(await admin.put("/admin/orders", { _id: onceOrder._id, status: "cancelled" }))
        const afterCancel = expectOk(await admin.get("/admin/promo-codes")).find((promo) => promo.code === "ONCE")
        assert.equal(afterCancel.used_count, 0)
        assert.equal(expectOk(await guest.get("/product/12")).count, 74)

        // промокод снова доступен: заказ из оставшейся в корзине бутылки
        const reused = expectOk(await demo.post("/orders", checkoutData({ customer_name: "Демо", promo_code: "once" })), 201)
        assert.equal(reused.promo_code, "ONCE")
        assert.equal(reused.promo_discount, 645)
        assert.equal(reused.total, 645)
        const afterReuse = expectOk(await admin.get("/admin/promo-codes")).find((promo) => promo.code === "ONCE")
        assert.equal(afterReuse.used_count, 1)
    })

    test("admin creates a promo code with validation", async () => {
        const base = { code: "TEST10", discount_percent: 10, min_order_total: 0, max_uses: "", is_active: true, expires_at: "" }

        expectError(await admin.post("/admin/promo-codes", { ...base, code: "ab" }), 400, /Код: от 3 до 30 символов/)
        expectError(await admin.post("/admin/promo-codes", { ...base, code: "код" }), 400, /Код: от 3 до 30 символов/)
        expectError(await admin.post("/admin/promo-codes", { ...base, discount_percent: 0 }), 400, "Скидка должна быть целым числом от 1 до 100")
        expectError(await admin.post("/admin/promo-codes", { ...base, discount_percent: 101 }), 400, "Скидка должна быть целым числом от 1 до 100")
        expectError(await admin.post("/admin/promo-codes", { ...base, discount_percent: 10.5 }), 400, "Скидка должна быть целым числом от 1 до 100")
        expectError(await admin.post("/admin/promo-codes", { ...base, min_order_total: -1 }), 400, "Минимальная сумма должна быть целым числом от 0")
        expectError(await admin.post("/admin/promo-codes", { ...base, max_uses: 0 }), 400, "Лимит использований должен быть целым числом от 1 или пустым")
        expectError(await admin.post("/admin/promo-codes", { ...base, expires_at: "2026-02-31" }), 400, "Укажите дату окончания в формате ГГГГ-ММ-ДД")
        expectError(await admin.post("/admin/promo-codes", { ...base, expires_at: "31.12.2026" }), 400, "Укажите дату окончания в формате ГГГГ-ММ-ДД")
        expectError(await admin.post("/admin/promo-codes", { ...base, code: "sale10" }), 409, "Промокод с таким кодом уже существует")

        const list = expectOk(await admin.post("/admin/promo-codes", {
            ...base,
            code: "test10",
            discount_percent: 15,
            min_order_total: 1000,
            max_uses: 5,
            expires_at: "2099-12-31"
        }))
        assert.equal(list.length, 6)
        const promo = list.find((item) => item.code === "TEST10")
        assert.ok(promo)
        assert.equal(promo.discount_percent, 15)
        assert.equal(promo.min_order_total, 1000)
        assert.equal(promo.max_uses, 5)
        assert.equal(promo.used_count, 0)
        assert.equal(promo.is_active, true)
        assert.equal(promo.expires_at, "2099-12-31")
    })

    test("admin updates and deletes a promo code", async () => {
        const created = expectOk(await admin.get("/admin/promo-codes")).find((item) => item.code === "TEST10")

        const updated = expectOk(await admin.put("/admin/promo-codes", {
            ...created,
            code: "test20",
            discount_percent: 20,
            min_order_total: 0,
            max_uses: null,
            is_active: false,
            expires_at: ""
        }))
        const promo = updated.find((item) => item._id === created._id)
        assert.equal(promo.code, "TEST20")
        assert.equal(promo.discount_percent, 20)
        assert.equal(promo.min_order_total, 0)
        assert.equal(promo.max_uses, null)
        assert.equal(promo.is_active, false)
        assert.equal(promo.expires_at, null)

        expectError(
            await admin.put("/admin/promo-codes", { ...promo, code: "SALE10" }),
            409,
            "Промокод с таким кодом уже существует"
        )
        expectError(await admin.put("/admin/promo-codes", { ...promo, _id: 999999 }), 404, "Промокод не найден")
        expectError(await admin.put("/admin/promo-codes", { ...promo, _id: "abc" }), 404, "Промокод не найден")

        const deleted = expectOk(await admin.delete(`/admin/promo-codes/${created._id}`))
        assert.equal(deleted.length, 5)
        assert.ok(!deleted.some((item) => item._id === created._id))

        const safe = expectOk(await admin.delete("/admin/promo-codes/999999"))
        assert.equal(safe.length, 5)

        // удалённый промокод больше не находится
        expectError(await demo.post("/promo-codes/validate", { code: "TEST20", items_total: 1000 }), 404, "Промокод не найден")
    })
})
