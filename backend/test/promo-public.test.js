const { describe, test, before, after } = require("node:test")
const assert = require("node:assert/strict")
const { startTestServer } = require("./helpers/server")
const { createClient } = require("./helpers/client")
const { expectOk, checkoutData } = require("./helpers/assert")

let app
let guest

before(async () => {
    app = await startTestServer()
    guest = createClient(app.baseUrl)
})

after(async () => {
    await app.close()
})

describe("public promo codes page API", () => {
    let admin
    let demo

    before(async () => {
        await app.resetDatabase()
        admin = createClient(app.baseUrl)
        await admin.login("admin", "admin123")
        demo = createClient(app.baseUrl)
        await demo.login("demo", "demo123")
    })

    test("returns only active, non-expired and non-exhausted promo codes without auth", async () => {
        const promos = expectOk(await guest.get("/promo-codes/public"))

        // SPRING15 (истёк) и OLD5 (выключен) не показываются; порядок — по размеру скидки
        assert.deepEqual(promos, [
            {
                code: "HIT20",
                discount_percent: 20,
                min_order_total: 5000,
                expires_at: null,
                remaining_uses: 3
            },
            {
                code: "SALE10",
                discount_percent: 10,
                min_order_total: 0,
                expires_at: null,
                remaining_uses: null
            }
        ])
    })

    test("excludes an exhausted promo code and reflects a limited remaining count", async () => {
        // Оформляем заказ с SALE10, затем ограничиваем лимит одним использованием — код исчерпан
        await demo.post("/basket/2/7", { product: 7, selected_count: 1 })
        expectOk(await demo.post("/orders", checkoutData({ promo_code: "SALE10" })), 201)

        const all = expectOk(await admin.get("/admin/promo-codes"))
        const sale10 = all.find((promo) => promo.code === "SALE10")
        assert.equal(sale10.used_count, 1)
        expectOk(await admin.put("/admin/promo-codes", { ...sale10, max_uses: 1 }))

        const promos = expectOk(await guest.get("/promo-codes/public"))
        assert.deepEqual(promos.map((promo) => promo.code), ["HIT20"])
        assert.equal(promos[0].remaining_uses, 3)

        // Новый активный код со сроком действия появляется в списке по убыванию скидки
        expectOk(await admin.post("/admin/promo-codes", {
            code: "NEW15",
            discount_percent: 15,
            min_order_total: 2000,
            max_uses: 2,
            expires_at: "2099-12-31",
            is_active: true
        }))
        const withNew = expectOk(await guest.get("/promo-codes/public"))
        assert.deepEqual(withNew.map((promo) => promo.code), ["HIT20", "NEW15"])
        assert.equal(withNew[1].expires_at, "2099-12-31")
        assert.equal(withNew[1].remaining_uses, 2)
    })
})
