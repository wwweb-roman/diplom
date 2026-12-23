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
            { title: "electronics", name: "Электроника", count: 3 },
            { title: "home", name: "Дом и кухня", count: 3 },
            { title: "clothes", name: "Одежда и обувь", count: 3 },
            { title: "sport", name: "Спорт и отдых", count: 3 }
        ])

        // первые два цвета отсортированы по количеству товаров, остальные — по алфавиту
        assert.deepEqual(facets.colors.slice(0, 2), [
            { value: "чёрный", count: 6 },
            { value: "белый", count: 2 }
        ])
        const colorCounts = Object.fromEntries(facets.colors.map((color) => [color.value, color.count]))
        assert.deepEqual(colorCounts, {
            "чёрный": 6,
            "белый": 2,
            "оливковый": 1,
            "серый": 1,
            "серебристый": 1,
            "фиолетовый": 1
        })

        assert.deepEqual(facets.price, { min: 1290, max: 54990 })
        assert.deepEqual(facets.stock, { in_stock: 12, out_of_stock: 0 })
        assert.deepEqual(facets.discount, { with_discount: 10, without_discount: 2 })
        assert.deepEqual(facets.rating, { four_plus: 6, total: 12 })
    })

    test("price range filter is inclusive and supports reversed bounds", async () => {
        const range = expectOk(await listProducts({ price_min: 5000, price_max: 20000, sort: "price_desc" }))
        assert.equal(range.total, 5)
        assert.deepEqual(range.items.map((item) => item._id), [3, 2, 6, 7, 11])

        const reversed = expectOk(await listProducts({ price_min: 1300, price_max: 500 }))
        assert.equal(reversed.total, 1)
        assert.equal(reversed.items[0]._id, 12)

        const invalid = expectOk(await listProducts({ price_min: "abc", price_max: "xyz" }))
        assert.equal(invalid.total, 12)
    })

    test("color facet supports single and multiple colors and combines with other filters", async () => {
        const black = expectOk(await listProducts({ color: "чёрный" }))
        assert.equal(black.total, 6)
        assert.deepEqual(black.items.map((item) => item._id).sort((a, b) => a - b), [1, 3, 4, 6, 9, 11])

        const blackOrWhite = expectOk(await listProducts({ color: "чёрный,белый" }))
        assert.equal(blackOrWhite.total, 8)
        assert.ok(blackOrWhite.items.some((item) => item._id === 2))
        assert.ok(blackOrWhite.items.some((item) => item._id === 5))

        const homeBlack = expectOk(await listProducts({ color: "чёрный", selected_category: "home" }))
        assert.equal(homeBlack.total, 2)
        assert.deepEqual(homeBlack.items.map((item) => item._id).sort((a, b) => a - b), [4, 6])

        const unknown = expectOk(await listProducts({ color: "розовый" }))
        assert.equal(unknown.total, 0)
    })

    test("discount and rating filters work and combine", async () => {
        const discounted = expectOk(await listProducts({ discounted: "1" }))
        assert.equal(discounted.total, 10)
        assert.ok(!discounted.items.some((item) => item._id === 9 || item._id === 12))

        const rated = expectOk(await listProducts({ rating_min: 4 }))
        assert.equal(rated.total, 6)
        assert.deepEqual(rated.items.map((item) => item._id).sort((a, b) => a - b), [1, 2, 4, 7, 10, 12])

        const ratedElectronics = expectOk(await listProducts({ rating_min: 4, selected_category: "electronics" }))
        assert.equal(ratedElectronics.total, 2)
        assert.deepEqual(ratedElectronics.items.map((item) => item._id).sort((a, b) => a - b), [1, 2])

        const invalidRating = expectOk(await listProducts({ rating_min: "abc" }))
        assert.equal(invalidRating.total, 12)

        const combined = expectOk(await listProducts({ selected_category: "clothes", price_min: 4000, discounted: "1" }))
        assert.deepEqual(combined.items.map((item) => item._id), [7], "backpack has no discount, hoodie is cheaper than 4000")

        const combinedColor = expectOk(await listProducts({ selected_category: "clothes", color: "чёрный" }))
        assert.deepEqual(combinedColor.items.map((item) => item._id), [9])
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
        assert.equal(byColor.colors.reduce((sum, color) => sum + color.count, 0), 12)
        assert.equal(byColor.colors.find((color) => color.value === "чёрный").count, 6)
        // счётчики категорий учитывают выбранный цвет: чёрных товаров 6
        assert.deepEqual(byColor.categories.map((category) => [category.title, category.count]), [
            ["electronics", 2],
            ["home", 2],
            ["clothes", 1],
            ["sport", 1]
        ])

        // фильтр по цене не сужает диапазон цен в фасете
        const byPrice = expectOk(await fetchFacets({ price_min: 5000, price_max: 20000 }))
        assert.deepEqual(byPrice.price, { min: 1290, max: 54990 })
        assert.equal(byPrice.colors.reduce((sum, color) => sum + color.count, 0), 5)
        assert.equal(byPrice.stock.in_stock, 5)

        // выбранная категория сохраняет счётчики других категорий
        const byCategory = expectOk(await fetchFacets({ selected_category: "home" }))
        assert.deepEqual(byCategory.categories.map((category) => [category.title, category.count]), [
            ["electronics", 3],
            ["home", 3],
            ["clothes", 3],
            ["sport", 3]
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
        assert.equal(inStock.total, 11)
        assert.ok(!inStock.items.some((item) => item._id === 5))

        const facets = expectOk(await fetchFacets({ in_stock: "1" }))
        assert.deepEqual(facets.stock, { in_stock: 11, out_of_stock: 1 })
        assert.equal(facets.categories.find((category) => category.title === "home").count, 2)

        const allFacets = expectOk(await fetchFacets())
        assert.deepEqual(allFacets.stock, { in_stock: 11, out_of_stock: 1 })

        expectOk(await admin.put("/admin/products", { ...lamp, count: 35 }))
    })

    test("color facet updates live after admin edits product specs", async () => {
        const products = expectOk(await admin.get("/admin/products"))
        const phone = products.find((product) => product._id === 1)
        const updatedSpecs = phone.specs.map((spec) => spec.name === "Цвет" ? { ...spec, value: "белый" } : spec)
        expectOk(await admin.put("/admin/products", { ...phone, specs: updatedSpecs }))

        const facets = expectOk(await fetchFacets())
        assert.equal(facets.colors.find((color) => color.value === "чёрный").count, 5)
        assert.equal(facets.colors.find((color) => color.value === "белый").count, 3)

        const white = expectOk(await listProducts({ color: "белый" }))
        assert.deepEqual(white.items.map((item) => item._id).sort((a, b) => a - b), [1, 2, 5])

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
        assert.deepEqual(asc.items.map((item) => item._id), [12, 10, 5, 8, 9, 11, 7, 6, 2, 3, 4, 1])

        const desc = expectOk(await listProducts({ sort: "price_desc" }))
        assert.deepEqual(desc.items.map((item) => item._id), [1, 4, 3, 2, 6, 7, 11, 9, 8, 5, 10, 12])

        assert.deepEqual(expectOk(await listProducts({ price_find: "cheaper" })).items.map((item) => item._id), asc.items.map((item) => item._id))
        assert.deepEqual(expectOk(await listProducts({ price_find: "more" })).items.map((item) => item._id), desc.items.map((item) => item._id))
    })

    test("discount sorting puts the biggest discount first", async () => {
        const discounted = expectOk(await listProducts({ sort: "discount" }))
        assert.deepEqual(discounted.items.map((item) => item._id), [6, 4, 2, 7, 11, 3, 1, 5, 8, 10, 9, 12])
        assert.ok(discounted.items.every((item, index, list) => index === 0 || list[index - 1].discount >= item.discount))
    })

    test("rating sorting orders by average rating then review count", async () => {
        const rated = expectOk(await listProducts({ sort: "rating" }))
        assert.deepEqual(rated.items.map((item) => item._id), [4, 10, 1, 2, 7, 12, 3, 5, 6, 8, 9, 11])
        assert.ok(rated.items.every((item, index, list) => index === 0 || list[index - 1].rating_average >= item.rating_average))
    })

    test("new sorting puts the most recently added product first", async () => {
        const seeded = expectOk(await listProducts({ sort: "new" }))
        assert.deepEqual(seeded.items.map((item) => item._id), [12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1])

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
        assert.equal(withNew.total, 13)
        assert.equal(withNew.items[0]._id, newProduct._id)

        expectOk(await admin.delete(`/admin/products/${newProduct._id}`))
    })

    test("popular sorting orders by sold quantity and ignores cancelled orders", async () => {
        const seeded = expectOk(await listProducts({ sort: "popular" }))
        assert.deepEqual(seeded.items.map((item) => item._id), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])

        // demo покупает бутылку x2 и кроссовки x1; anna — бутылку x1, затем отменяет заказ
        await demo.post("/basket/2/12", { product: 12, selected_count: 2 })
        await demo.post("/basket/2/7", { product: 7, selected_count: 1 })
        expectOk(await demo.post("/orders", checkoutData({ customer_name: "Демо" })), 201)

        await anna.post("/basket/3/12", { product: 12, selected_count: 5 })
        const annaOrder = expectOk(await anna.post("/orders", checkoutData({ customer_name: "Анна" })), 201)
        expectOk(await admin.put("/admin/orders", { _id: annaOrder._id, status: "cancelled" }))

        const popular = expectOk(await listProducts({ sort: "popular" }))
        assert.deepEqual(popular.items.slice(0, 4).map((item) => item._id), [12, 7, 1, 2])
        assert.equal(popular.total, 12)

        // лидеры продаж также первыми при пагинации по умолчанию limit_page=5
        const firstPage = expectOk(await guest.get("/products?sort=popular"))
        assert.deepEqual(firstPage.items.map((item) => item._id), [12, 7, 1, 2, 3])
        assert.equal(firstPage.total, 12)
    })

    test("filters, sorting and pagination work together", async () => {
        // скидочные товары дороже 5000, сначала самые дешёвые, страница 2 по 3 товара
        const page1 = expectOk(await listProducts({
            discounted: "1",
            price_min: 5000,
            sort: "price_asc",
            limit_page: 3,
            page: 1
        }))
        assert.equal(page1.total, 7)
        assert.deepEqual(page1.items.map((item) => item._id), [11, 7, 6])

        const page2 = expectOk(await listProducts({
            discounted: "1",
            price_min: 5000,
            sort: "price_asc",
            limit_page: 3,
            page: 2
        }))
        assert.equal(page2.total, 7)
        assert.deepEqual(page2.items.map((item) => item._id), [2, 3, 4])

        const page3 = expectOk(await listProducts({
            discounted: "1",
            price_min: 5000,
            sort: "price_asc",
            limit_page: 3,
            page: 3
        }))
        assert.deepEqual(page3.items.map((item) => item._id), [1])
    })
})
