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

const listProducts = (params = {}) => {
    const search = new URLSearchParams({ limit_page: 100, ...params })
    return guest.get(`/products?${search}`)
}

const fetchFacets = (params = {}) => guest.get(`/products/facets?${new URLSearchParams(params)}`)

describe("catalog facets and filters", () => {
    let admin

    before(async () => {
        await app.resetDatabase()
        admin = createClient(app.baseUrl)
        await admin.login("admin", "admin123")
    })

    test("facets return seeded counts, price range and colors", async () => {
        const facets = expectOk(await fetchFacets())

        assert.deepEqual(facets.categories, [
            { title: "electronics", name: "Электроника", count: 12 },
            { title: "home", name: "Дом и кухня", count: 12 },
            { title: "clothes", name: "Одежда и обувь", count: 12 },
            { title: "sport", name: "Спорт и отдых", count: 12 }
        ])

        // цвета отсортированы по количеству товаров, при равенстве — по алфавиту
        assert.deepEqual(facets.colors.slice(0, 3), [
            { value: "чёрный", count: 18 },
            { value: "белый", count: 8 },
            { value: "серый", count: 5 }
        ])
        const colorCounts = Object.fromEntries(facets.colors.map((color) => [color.value, color.count]))
        assert.deepEqual(colorCounts, {
            "чёрный": 18,
            "белый": 8,
            "серый": 5,
            "зелёный": 3,
            "оливковый": 3,
            "серебристый": 3,
            "фиолетовый": 3,
            "бежевый": 2,
            "коричневый": 2,
            "синий": 1
        })

        assert.deepEqual(facets.price, { min: 890, max: 69990 })
        assert.deepEqual(facets.stock, { in_stock: 48, out_of_stock: 0 })
        assert.deepEqual(facets.discount, { with_discount: 34, without_discount: 14 })
        assert.deepEqual(facets.rating, { four_plus: 6, total: 48 })
    })

    test("price range filter is inclusive and supports reversed bounds", async () => {
        const range = expectOk(await listProducts({ price_min: 5000, price_max: 20000, sort: "price_desc" }))
        assert.equal(range.total, 16)
        assert.deepEqual(range.items.map((item) => item._id), [3, 26, 2, 6, 25, 18, 38, 33, 7, 11, 16, 22, 36, 28, 31, 46])

        const reversed = expectOk(await listProducts({ price_min: 1300, price_max: 500 }))
        assert.equal(reversed.total, 5)
        assert.deepEqual(reversed.items.map((item) => item._id), [35, 48, 47, 12, 40])

        const invalid = expectOk(await listProducts({ price_min: "abc", price_max: "xyz" }))
        assert.equal(invalid.total, 48)
    })

    test("color facet supports single and multiple colors and combines with other filters", async () => {
        const black = expectOk(await listProducts({ color: "чёрный" }))
        assert.equal(black.total, 18)
        assert.deepEqual(black.items.map((item) => item._id).sort((a, b) => a - b), [1, 3, 4, 6, 9, 11, 13, 19, 20, 21, 28, 30, 34, 39, 40, 42, 46, 47])

        const blackOrWhite = expectOk(await listProducts({ color: "чёрный,белый" }))
        assert.equal(blackOrWhite.total, 26)
        assert.ok(blackOrWhite.items.some((item) => item._id === 2))
        assert.ok(blackOrWhite.items.some((item) => item._id === 5))

        const homeBlack = expectOk(await listProducts({ color: "чёрный", selected_category: "home" }))
        assert.equal(homeBlack.total, 4)
        assert.deepEqual(homeBlack.items.map((item) => item._id).sort((a, b) => a - b), [4, 6, 28, 30])

        const unknown = expectOk(await listProducts({ color: "розовый" }))
        assert.equal(unknown.total, 0)
    })

    test("discount and rating filters work and combine", async () => {
        const discounted = expectOk(await listProducts({ discounted: "1" }))
        assert.equal(discounted.total, 34)
        assert.ok(!discounted.items.some((item) => item._id === 9 || item._id === 12))

        const rated = expectOk(await listProducts({ rating_min: 4 }))
        assert.equal(rated.total, 6)
        assert.deepEqual(rated.items.map((item) => item._id).sort((a, b) => a - b), [1, 2, 4, 7, 10, 12])

        const ratedElectronics = expectOk(await listProducts({ rating_min: 4, selected_category: "electronics" }))
        assert.equal(ratedElectronics.total, 2)
        assert.deepEqual(ratedElectronics.items.map((item) => item._id).sort((a, b) => a - b), [1, 2])

        const invalidRating = expectOk(await listProducts({ rating_min: "abc" }))
        assert.equal(invalidRating.total, 48)

        const combined = expectOk(await listProducts({ selected_category: "clothes", price_min: 4000, discounted: "1" }))
        assert.equal(combined.total, 6)
        assert.deepEqual(combined.items.map((item) => item._id), [37, 31, 36, 7, 33, 38], "discounted clothes from 4000 sorted by price ASC")

        const combinedColor = expectOk(await listProducts({ selected_category: "clothes", color: "чёрный" }))
        assert.equal(combinedColor.total, 3)
        assert.deepEqual(combinedColor.items.map((item) => item._id), [34, 39, 9])
    })

    test("facets respect search and filters but ignore their own filter", async () => {
        const search = expectOk(await fetchFacets({ query_text: "бутылка" }))
        assert.deepEqual(search.categories, [{ title: "sport", name: "Спорт и отдых", count: 1 }])
        assert.deepEqual(search.colors, [{ value: "серебристый", count: 1 }])
        assert.deepEqual(search.price, { min: 1290, max: 1290 })
        assert.deepEqual(search.stock, { in_stock: 1, out_of_stock: 0 })
        assert.deepEqual(search.discount, { with_discount: 0, without_discount: 1 })
        assert.deepEqual(search.rating, { four_plus: 1, total: 1 })

        // выбранный цвет не должен обнулять счётчики остальных цветов
        const byColor = expectOk(await fetchFacets({ color: "чёрный" }))
        assert.equal(byColor.colors.reduce((sum, color) => sum + color.count, 0), 48)
        assert.equal(byColor.colors.find((color) => color.value === "чёрный").count, 18)
        // счётчики категорий учитывают выбранный цвет: чёрных товаров 18
        assert.deepEqual(byColor.categories.map((category) => [category.title, category.count]), [
            ["electronics", 6],
            ["home", 4],
            ["clothes", 3],
            ["sport", 5]
        ])

        // фильтр по цене не сужает диапазон цен в фасете
        const byPrice = expectOk(await fetchFacets({ price_min: 5000, price_max: 20000 }))
        assert.deepEqual(byPrice.price, { min: 890, max: 69990 })
        assert.equal(byPrice.colors.reduce((sum, color) => sum + color.count, 0), 16)
        assert.equal(byPrice.stock.in_stock, 16)

        // выбранная категория сохраняет счётчики других категорий
        const byCategory = expectOk(await fetchFacets({ selected_category: "home" }))
        assert.deepEqual(byCategory.categories.map((category) => [category.title, category.count]), [
            ["electronics", 12],
            ["home", 12],
            ["clothes", 12],
            ["sport", 12]
        ])

        // остальные фильтры применяются к счётчикам категорий
        const homeRated = expectOk(await fetchFacets({ selected_category: "home", rating_min: 4 }))
        assert.deepEqual(homeRated.categories, [
            { title: "electronics", name: "Электроника", count: 2 },
            { title: "home", name: "Дом и кухня", count: 1 },
            { title: "clothes", name: "Одежда и обувь", count: 1 },
            { title: "sport", name: "Спорт и отдых", count: 2 }
        ])
    })

    test("in-stock filter hides sold-out products and counts them in facets", async () => {
        const products = expectOk(await admin.get("/admin/products"))
        const lamp = products.find((product) => product._id === 5)
        expectOk(await admin.put("/admin/products", { ...lamp, count: 0 }))

        const inStock = expectOk(await listProducts({ in_stock: "1" }))
        assert.equal(inStock.total, 47)
        assert.ok(!inStock.items.some((item) => item._id === 5))

        const facets = expectOk(await fetchFacets({ in_stock: "1" }))
        assert.deepEqual(facets.stock, { in_stock: 47, out_of_stock: 1 })
        assert.equal(facets.categories.find((category) => category.title === "home").count, 11)

        const allFacets = expectOk(await fetchFacets())
        assert.deepEqual(allFacets.stock, { in_stock: 47, out_of_stock: 1 })

        expectOk(await admin.put("/admin/products", { ...lamp, count: 35 }))
    })

    test("color facet updates live after admin edits product specs", async () => {
        const products = expectOk(await admin.get("/admin/products"))
        const phone = products.find((product) => product._id === 1)
        const updatedSpecs = phone.specs.map((spec) => spec.name === "Цвет" ? { ...spec, value: "белый" } : spec)
        expectOk(await admin.put("/admin/products", { ...phone, specs: updatedSpecs }))

        const facets = expectOk(await fetchFacets())
        assert.equal(facets.colors.find((color) => color.value === "чёрный").count, 17)
        assert.equal(facets.colors.find((color) => color.value === "белый").count, 9)

        const white = expectOk(await listProducts({ color: "белый" }))
        assert.deepEqual(white.items.map((item) => item._id).sort((a, b) => a - b), [1, 2, 5, 16, 18, 22, 25, 27, 32])

        expectOk(await admin.put("/admin/products", { ...phone, specs: phone.specs }))
    })
})

describe("catalog sorting", () => {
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

    test("price sorting ASC and DESC (with legacy price_find support)", async () => {
        const asc = expectOk(await listProducts({ sort: "price_asc" }))
        assert.deepEqual(asc.items.map((item) => item._id), [35, 48, 47, 12, 40, 34, 41, 32, 43, 29, 10, 20, 42, 23, 39, 45, 44, 5, 19, 30, 8, 24, 37, 9, 17, 27, 31, 46, 28, 22, 36, 11, 16, 7, 33, 18, 38, 6, 25, 2, 26, 3, 4, 21, 14, 1, 15, 13])

        const desc = expectOk(await listProducts({ sort: "price_desc" }))
        assert.deepEqual(desc.items.map((item) => item._id), [13, 15, 1, 14, 21, 4, 3, 26, 2, 6, 25, 18, 38, 33, 7, 11, 16, 22, 36, 28, 31, 46, 9, 17, 27, 37, 8, 24, 5, 19, 30, 44, 45, 23, 39, 10, 20, 42, 29, 32, 43, 41, 34, 12, 40, 47, 35, 48])

        assert.deepEqual(expectOk(await listProducts({ price_find: "cheaper" })).items.map((item) => item._id), asc.items.map((item) => item._id))
        assert.deepEqual(expectOk(await listProducts({ price_find: "more" })).items.map((item) => item._id), desc.items.map((item) => item._id))
    })

    test("discount sorting puts the biggest discount first", async () => {
        const discounted = expectOk(await listProducts({ sort: "discount" }))
        assert.deepEqual(discounted.items.map((item) => item._id), [6, 4, 16, 25, 33, 2, 7, 11, 19, 22, 28, 36, 38, 3, 18, 46, 1, 5, 8, 10, 14, 20, 23, 26, 29, 31, 37, 41, 44, 21, 15, 13, 30, 43, 9, 12, 17, 24, 27, 32, 34, 35, 39, 40, 42, 45, 47, 48])
        assert.ok(discounted.items.every((item, index, list) => index === 0 || list[index - 1].discount >= item.discount))
    })

    test("rating sorting orders by average rating then review count", async () => {
        const rated = expectOk(await listProducts({ sort: "rating" }))
        assert.deepEqual(rated.items.map((item) => item._id), [4, 10, 1, 2, 7, 12, 3, 5, 6, 8, 9, 11, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48])
        assert.ok(rated.items.every((item, index, list) => index === 0 || list[index - 1].rating_average >= item.rating_average))
    })

    test("new sorting puts the most recently added product first", async () => {
        const seeded = expectOk(await listProducts({ sort: "new" }))
        assert.deepEqual(seeded.items.map((item) => item._id), Array.from({ length: 48 }, (_, index) => 48 - index))

        const created = expectOk(await admin.post("/admin/products", {
            title: "Самый новый товар",
            price: 1500,
            image_url: "https://example.com/new.jpg",
            count: 3,
            category: 1,
            discount: 0
        }))
        const newProduct = created.find((product) => product.title === "Самый новый товар")

        const withNew = expectOk(await listProducts({ sort: "new" }))
        assert.equal(withNew.total, 49)
        assert.equal(withNew.items[0]._id, newProduct._id)

        expectOk(await admin.delete(`/admin/products/${newProduct._id}`))
    })

    test("popular sorting orders by sold quantity and ignores cancelled orders", async () => {
        const seeded = expectOk(await listProducts({ sort: "popular" }))
        assert.deepEqual(seeded.items.map((item) => item._id), Array.from({ length: 48 }, (_, index) => index + 1))

        // demo покупает бутылку x2 и кроссовки x1; anna — бутылку x1, затем отменяет заказ
        await demo.post("/basket/2/12", { product: 12, selected_count: 2 })
        await demo.post("/basket/2/7", { product: 7, selected_count: 1 })
        expectOk(await demo.post("/orders", checkoutData({ customer_name: "Демо" })), 201)

        await anna.post("/basket/3/12", { product: 12, selected_count: 5 })
        const annaOrder = expectOk(await anna.post("/orders", checkoutData({ customer_name: "Анна" })), 201)
        expectOk(await admin.put("/admin/orders", { _id: annaOrder._id, status: "cancelled" }))

        const popular = expectOk(await listProducts({ sort: "popular" }))
        assert.deepEqual(popular.items.slice(0, 4).map((item) => item._id), [12, 7, 1, 2])
        assert.equal(popular.total, 48)

        // лидеры продаж также первыми при пагинации по умолчанию limit_page=5
        const firstPage = expectOk(await guest.get("/products?sort=popular"))
        assert.deepEqual(firstPage.items.map((item) => item._id), [12, 7, 1, 2, 3])
        assert.equal(firstPage.total, 48)
    })

    test("filters, sorting and pagination work together", async () => {
        // скидочные товары дороже 5000, сначала самые дешёвые, страницы по 3 товара
        const expectedIds = [31, 46, 28, 22, 36, 11, 16, 7, 33, 18, 38, 6, 25, 2, 26, 3, 4, 21, 14, 1, 15, 13]
        const pages = []
        for (let page = 1; page <= 8; page += 1) {
            pages.push(expectOk(await listProducts({
                discounted: "1",
                price_min: 5000,
                sort: "price_asc",
                limit_page: 3,
                page
            })))
        }

        assert.ok(pages.every((page) => page.total === 22))
        assert.deepEqual(pages[0].items.map((item) => item._id), [31, 46, 28])
        assert.deepEqual(pages[1].items.map((item) => item._id), [22, 36, 11])
        assert.deepEqual(pages[7].items.map((item) => item._id), [13])

        const collected = pages.flatMap((page) => page.items.map((item) => item._id))
        assert.deepEqual(collected, expectedIds)
        assert.ok(pages.flatMap((page) => page.items).every((item, index, list) => index === 0 || list[index - 1].price <= item.price))
    })
})
