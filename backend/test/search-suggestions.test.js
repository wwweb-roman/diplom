const { describe, test, before, after } = require("node:test")
const assert = require("node:assert/strict")
const { startTestServer } = require("./helpers/server")
const { createClient } = require("./helpers/client")
const { expectOk } = require("./helpers/assert")

let app
let guest

before(async () => {
    app = await startTestServer()
    guest = createClient(app.baseUrl)
})

after(async () => {
    await app.close()
})

const suggest = (q) => guest.get(`/search/suggestions?${new URLSearchParams(q === undefined ? {} : { q })}`)

describe("search suggestions: products and categories", () => {
    before(async () => {
        await app.resetDatabase()
    })

    test("returns empty lists for missing or too short queries", async () => {
        for (const query of [undefined, "", " ", "с"]) {
            const data = expectOk(await suggest(query))
            assert.deepEqual(data.products, [])
            assert.deepEqual(data.categories, [])
        }
    })

    test("finds products by title and description with prefix matches first", async () => {
        const data = expectOk(await suggest("  смарт  "))
        assert.equal(data.query, "смарт")
        assert.ok(data.products.length >= 2)

        // Товары с «смарт…» в начале названия идут раньше совпадения из описания (пауэрбанк)
        assert.deepEqual(data.products.slice(0, 2).map((product) => product.title), [
            "Смартфон Nova",
            "Смартфон Nova Ultra"
        ])
        assert.ok(data.products.some((product) => product.title === "Пауэрбанк ChargeUp 10000"))

        for (const product of data.products) {
            assert.equal(typeof product._id, "number")
            assert.equal(typeof product.title, "string")
            assert.ok(product.price > 0)
            assert.match(product.image_url, /^\/products\/.+\.svg$/)
            assert.equal(typeof product.discount, "number")
            assert.ok(product.category && product.category.title && product.category.name)
        }
    })

    test("matches descriptions case-insensitively and respects the six-product limit", async () => {
        const byDescription = expectOk(await suggest("шумоподавлением"))
        assert.deepEqual(byDescription.products.map((product) => product.title), ["Наушники Aurora Pro"])

        const broad = expectOk(await suggest("а")) // слишком короткий
        assert.deepEqual(broad.products, [])

        const many = expectOk(await suggest("но"))
        assert.ok(many.products.length <= 6)
        assert.ok(many.products.length > 0)
    })

    test("finds categories by title and Russian name with product counts", async () => {
        const byName = expectOk(await suggest("электр"))
        assert.deepEqual(byName.categories, [
            { _id: 1, title: "electronics", name: "Электроника", products_count: 12 }
        ])

        const byTitle = expectOk(await suggest("clot"))
        assert.deepEqual(byTitle.categories, [
            { _id: 3, title: "clothes", name: "Одежда и обувь", products_count: 12 }
        ])

        const both = expectOk(await suggest("дом"))
        assert.deepEqual(both.categories.map((category) => category.title), ["home"])
    })

    test("returns empty lists when nothing matches", async () => {
        const data = expectOk(await suggest("квадрокоптер"))
        assert.deepEqual(data.products, [])
        assert.deepEqual(data.categories, [])
        assert.equal(data.query, "квадрокоптер")
    })
})
