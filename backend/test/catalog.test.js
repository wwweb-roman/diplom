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

const fetchProducts = (overrides = {}) => {
    const params = new URLSearchParams({
        limit_page: 5,
        query_text: "",
        page: 1,
        price_find: "more",
        selected_category: "all",
        ...overrides
    })
    return guest.get(`/products?${params}`)
}

describe("catalog: pagination, search and filters", () => {
    before(async () => {
        await app.resetDatabase()
    })

    test("default /products returns first 5 of 96", async () => {
        const data = expectOk(await guest.get("/products"))
        assert.equal(data.items.length, 5)
        assert.equal(data.total, 96)
    })

    test("sorted by price DESC across pages without overlap", async () => {
        const collected = []
        for (let page = 1; page <= 20; page += 1) {
            const data = expectOk(await fetchProducts({ page }))
            assert.equal(data.total, 96)
            assert.ok(data.items.every((item, index, list) => index === 0 || list[index - 1].price >= item.price))
            collected.push(...data.items.map((item) => item._id))
        }

        assert.equal(collected.length, 96)
        assert.equal(new Set(collected).size, 96, "pages must not overlap")
        assert.deepEqual(collected.slice(0, 5), [13, 15, 1, 14, 21])
        assert.deepEqual(collected.slice(-3), [77, 83, 88])
    })

    test("infinite scroll batches: 30 products per page, four batches cover the catalog", async () => {
        const expectedIds = [
            Array.from({ length: 30 }, (_, index) => index + 1),
            Array.from({ length: 30 }, (_, index) => index + 31),
            Array.from({ length: 30 }, (_, index) => index + 61),
            Array.from({ length: 6 }, (_, index) => index + 91)
        ]

        for (let page = 1; page <= 4; page += 1) {
            const data = expectOk(await fetchProducts({ limit_page: 30, page, sort: "popular" }))
            assert.equal(data.total, 96)
            assert.deepEqual(data.items.map((item) => item._id), expectedIds[page - 1], `page ${page}`)
        }

        const allIds = expectedIds.flat()
        assert.equal(new Set(allIds).size, 96, "batches must not overlap")

        const page5 = expectOk(await fetchProducts({ limit_page: 30, page: 5, sort: "popular" }))
        assert.equal(page5.items.length, 0)
        assert.equal(page5.total, 96)
    })

    test("page beyond the range returns empty list with the same total", async () => {
        const data = expectOk(await fetchProducts({ page: 100 }))
        assert.equal(data.items.length, 0)
        assert.equal(data.total, 96)
    })

    test("price_find=cheaper sorts ASC", async () => {
        const data = expectOk(await fetchProducts({ price_find: "cheaper", limit_page: 100 }))
        assert.equal(data.total, 96)
        assert.deepEqual(data.items.map((item) => item._id), [35, 48, 52, 61, 64, 65, 69, 77, 83, 88, 47, 72, 84, 71, 81, 53, 68, 91, 12, 40, 49, 62, 76, 86, 50, 85, 34, 55, 87, 60, 73, 41, 58, 82, 32, 43, 78, 96, 29, 54, 74, 89, 10, 20, 42, 51, 79, 92, 23, 39, 57, 70, 80, 95, 45, 90, 44, 59, 5, 19, 30, 56, 66, 75, 94, 8, 24, 63, 93, 37, 67, 9, 17, 27, 31, 46, 28, 22, 36, 11, 16, 7, 33, 18, 38, 6, 25, 2, 26, 3, 4, 21, 14, 1, 15, 13])
    })

    test("search matches title and description case-insensitively", async () => {
        const singleCases = [
            ["шумоподавлением", "Наушники Aurora Pro"],
            ["капсул", "Капсульная кофемашина Brew One"]
        ]
        for (const [query, expectedTitle] of singleCases) {
            const data = expectOk(await fetchProducts({ query_text: query, limit_page: 50 }))
            assert.equal(data.total, 1, `query "${query}"`)
            assert.equal(data.items[0].title, expectedTitle, `query "${query}"`)
        }

        // «нержавеющей» встречается в описаниях бутылки и миски для питомцев
        const steel = expectOk(await fetchProducts({ query_text: "нержавеющей", limit_page: 50 }))
        assert.equal(steel.total, 2)
        assert.deepEqual(steel.items.map((item) => item.title).sort(), [
            "Бутылка для воды Aqua 750 мл",
            "Миска на подставке Double Bowl"
        ])

        // "смартфон" встречается в названии и в описаниях нескольких товаров
        const phones = expectOk(await fetchProducts({ query_text: "смартфон", limit_page: 50 }))
        assert.equal(phones.total, 3)
        assert.deepEqual(phones.items.map((item) => item.title).sort(), [
            "Пауэрбанк ChargeUp 10000",
            "Смартфон Nova",
            "Смартфон Nova Ultra"
        ])

        // регистронезависимый поиск по подстроке в названии
        const backpacks = expectOk(await fetchProducts({ query_text: "НОУТ", limit_page: 50 }))
        assert.equal(backpacks.total, 2)
        assert.deepEqual(backpacks.items.map((item) => item.title).sort(), ["Ноутбук AirBook 14", "Рюкзак City Pack 20 л"])
    })

    test("search with no matches returns 0 items and total 0", async () => {
        for (const query of ["квадрокоптер", "несуществующий"]) {
            const data = expectOk(await fetchProducts({ query_text: query }))
            assert.equal(data.items.length, 0)
            assert.equal(data.total, 0)
        }
    })

    test("category filter works by title and by Russian name", async () => {
        for (const category of ["electronics", "home", "clothes", "sport", "books", "beauty", "kids", "pets"]) {
            const data = expectOk(await fetchProducts({ selected_category: category, limit_page: 50 }))
            assert.equal(data.total, 12, category)
            assert.ok(data.items.every((item) => item.category.title === category))
        }

        const byName = expectOk(await fetchProducts({ selected_category: "Электроника", limit_page: 50 }))
        assert.equal(byName.total, 12)
        assert.deepEqual(byName.items.map((item) => item._id).sort((a, b) => a - b), [1, 2, 3, 13, 14, 15, 16, 17, 18, 19, 20, 21])

        const unknown = expectOk(await fetchProducts({ selected_category: "unknown-category" }))
        assert.equal(unknown.total, 0)
        assert.equal(unknown.items.length, 0)
    })

    test("category filter respects pagination and combines with search", async () => {
        const page1 = expectOk(await fetchProducts({ selected_category: "electronics", limit_page: 5 }))
        assert.equal(page1.total, 12)
        assert.equal(page1.items.length, 5)

        const page2 = expectOk(await fetchProducts({ selected_category: "electronics", limit_page: 5, page: 2 }))
        assert.equal(page2.total, 12)
        assert.equal(page2.items.length, 5)

        const page3 = expectOk(await fetchProducts({ selected_category: "electronics", limit_page: 5, page: 3 }))
        assert.equal(page3.total, 12)
        assert.equal(page3.items.length, 2)

        const seen = [...page1.items, ...page2.items, ...page3.items].map((item) => item._id)
        assert.equal(new Set(seen).size, 12)

        const combined = expectOk(await fetchProducts({ selected_category: "electronics", query_text: "120 Гц" }))
        assert.equal(combined.total, 1)
        assert.equal(combined.items[0]._id, 1)

        // "AMOLED" в описании часов тоже содержит "OLED"
        const amoled = expectOk(await fetchProducts({ selected_category: "electronics", query_text: "OLED" }))
        assert.deepEqual(amoled.items.map((item) => item._id), [1, 3])

        const mismatch = expectOk(await fetchProducts({ selected_category: "home", query_text: "шумоподавлением" }))
        assert.equal(mismatch.total, 0)
    })

    test("limit is clamped and non-numeric params fall back to defaults", async () => {
        const clamped = expectOk(await fetchProducts({ limit_page: 1000 }))
        assert.equal(clamped.items.length, 96)
        assert.equal(clamped.total, 96)

        const fallback = expectOk(await fetchProducts({ limit_page: "abc", page: "xyz" }))
        assert.equal(fallback.items.length, 5)
        assert.equal(fallback.total, 96)
        assert.deepEqual(fallback.items.map((item) => item._id), [13, 15, 1, 14, 21])
    })

    test("list items include description, specs, category and rating", async () => {
        const data = expectOk(await fetchProducts({ limit_page: 100 }))
        assert.ok(data.items.every((item) => typeof item.description === "string" && Array.isArray(item.specs)))
        const phone = data.items.find((item) => item._id === 1)
        assert.equal(phone.rating_average, 4.5)
        assert.equal(phone.rating_count, 2)
        assert.equal(phone.category.name, "Электроника")
    })

    test("/categories returns catalog categories", async () => {
        const categories = expectOk(await guest.get("/categories"))
        assert.equal(categories.length, 8)
        assert.deepEqual(
            categories.map((c) => c.title),
            ["electronics", "home", "clothes", "sport", "books", "beauty", "kids", "pets"]
        )
    })

    test("adding and deleting a product updates the total", async () => {
        const admin = createClient(app.baseUrl)
        await admin.login("admin", "admin123")

        const created = expectOk(await admin.post("/admin/products", {
            title: "Товар для пагинации",
            price: 10,
            image_url: "https://example.com/p.jpg",
            count: 1,
            category: 1,
            discount: 0
        }))
        const temp = created.find((product) => product.title === "Товар для пагинации")
        assert.ok(temp)

        const withTemp = expectOk(await fetchProducts({ limit_page: 100 }))
        assert.equal(withTemp.total, 97)
        assert.equal(withTemp.items.length, 97)

        await admin.delete(`/admin/products/${temp._id}`)
        const afterDelete = expectOk(await fetchProducts({ limit_page: 100 }))
        assert.equal(afterDelete.total, 96)
        assert.equal(afterDelete.items.length, 96)
    })
})

describe("catalog: product details, specs and admin editing", () => {
    let admin

    before(async () => {
        await app.resetDatabase()
        admin = createClient(app.baseUrl)
        await admin.login("admin", "admin123")
    })

    test("product card is public and includes description and specs", async () => {
        const product = expectOk(await guest.get("/product/1"))
        assert.equal(product.title, "Смартфон Nova")
        assert.equal(product.price, 54990)
        assert.equal(product.discount, 10)
        assert.equal(product.count, 24)
        assert.equal(product.category.title, "electronics")
        assert.ok(product.description.length > 40)
        assert.ok(product.description.includes("OLED"))
        assert.equal(product.specs.length, 7)
        assert.deepEqual(product.specs[0], { name: "Экран", value: "6.5″ OLED, 120 Гц" })
        assert.deepEqual(product.specs[6], { name: "Цвет", value: "чёрный" })
        assert.equal(product.rating_average, 4.5)
        assert.equal(product.rating_count, 2)
    })

    test("missing or invalid product id returns data null without an error", async () => {
        for (const id of ["999999", "abc"]) {
            const res = await guest.get(`/product/${id}`)
            assert.equal(res.status, 200)
            assert.equal(res.json.error, null)
            assert.equal(res.json.data, null)
        }
    })

    test("ratings are calculated from seeded reviews", async () => {
        const brew = expectOk(await guest.get("/product/4"))
        assert.equal(brew.rating_average, 5)
        assert.equal(brew.rating_count, 1)

        const watch = expectOk(await guest.get("/product/3"))
        assert.equal(watch.rating_average, 0)
        assert.equal(watch.rating_count, 0)
    })

    test("admin product list contains description, specs and category id", async () => {
        const products = expectOk(await admin.get("/admin/products"))
        assert.equal(products.length, 96)
        assert.deepEqual(products.map((product) => product._id), Array.from({ length: 96 }, (_, index) => index + 1))

        const phone = products.find((product) => product._id === 1)
        assert.ok(phone.description.length > 0)
        assert.equal(phone.specs.length, 7)
        assert.equal(phone.category, 1)
    })

    test("updating a product saves description and filters invalid specs", async () => {
        const products = expectOk(await admin.get("/admin/products"))
        const phone = products.find((product) => product._id === 1)

        const res = await admin.put("/admin/products", {
            ...phone,
            description: "Обновлённое описание для проверки.",
            specs: [
                { name: "Экран", value: "6.7″ AMOLED" },
                { name: "Память", value: "512 ГБ" },
                { name: "  ", value: "мусор" },
                { name: "Без значения", value: "" },
                { name: 123, value: "не строка" }
            ]
        })
        expectOk(res)

        const updated = expectOk(await guest.get("/product/1"))
        assert.equal(updated.description, "Обновлённое описание для проверки.")
        assert.equal(updated.specs.length, 2)
        assert.deepEqual(updated.specs[1], { name: "Память", value: "512 ГБ" })
        assert.equal(updated.rating_average, 4.5, "ratings must be kept after edit")
    })

    test("non-array specs are safely normalized to an empty list", async () => {
        const products = expectOk(await admin.get("/admin/products"))
        const phone = products.find((product) => product._id === 1)

        expectOk(await admin.put("/admin/products", { ...phone, specs: "not-an-array" }))
        const updated = expectOk(await guest.get("/product/1"))
        assert.deepEqual(updated.specs, [])
    })

    test("creating a product stores description and specs", async () => {
        const created = expectOk(await admin.post("/admin/products", {
            title: "Тестовый товар с описанием",
            price: 1000,
            image_url: "https://example.com/x.jpg",
            count: 5,
            category: 1,
            discount: 0,
            description: "Описание нового товара.",
            specs: [{ name: "Цвет", value: "зелёный" }]
        }))
        const product = created.find((item) => item.title === "Тестовый товар с описанием")
        assert.ok(product)
        assert.equal(product.description, "Описание нового товара.")
        assert.deepEqual(product.specs, [{ name: "Цвет", value: "зелёный" }])

        await admin.delete(`/admin/products/${product._id}`)
    })

    test("product creation requires auth and validates payload", async () => {
        expectError(await guest.post("/admin/products", { title: "x" }), 401, "Unauthorized")

        const invalid = await admin.post("/admin/products", { title: "x" })
        assert.equal(invalid.status, 200)
        assert.ok(invalid.json.error)
        assert.equal(invalid.json.data, null)
    })
})
