const { describe, test, before, after } = require("node:test")
const assert = require("node:assert/strict")
const { startTestServer } = require("./helpers/server")
const { createClient } = require("./helpers/client")
const { expectError, expectOk, checkoutData } = require("./helpers/assert")

let app

before(async () => {
    app = await startTestServer()
})

after(async () => {
    await app.close()
})

describe("admin dashboard overview", () => {
    let admin
    let demo
    let anna
    let order1
    let order2
    let order3

    before(async () => {
        await app.resetDatabase()
        admin = createClient(app.baseUrl)
        await admin.login("admin", "admin123")
        demo = createClient(app.baseUrl)
        await demo.login("demo", "demo123")
        anna = createClient(app.baseUrl)
        await anna.login("anna", "anna123")
    })

    test("overview requires admin rights", async () => {
        const guest = createClient(app.baseUrl)
        expectError(await guest.get("/admin/overview"), 401, "Unauthorized")

        const asDemo = await demo.get("/admin/overview")
        assert.equal(asDemo.json.error, "Access denied")
        assert.ok(!asDemo.json.data)
    })

    test("fresh seeded shop shows zero sales and actual catalog/review counts", async () => {
        const dashboard = expectOk(await admin.get("/admin/overview"))
        assert.equal(dashboard.revenue, 0)
        assert.equal(dashboard.orders_total, 0)
        assert.equal(dashboard.average_order, 0)
        assert.equal(dashboard.active_orders_count, 0)
        assert.deepEqual(dashboard.orders_by_status, { new: 0, processing: 0, done: 0, cancelled: 0 })
        assert.deepEqual(dashboard.status_funnel, { created: 0, processing: 0, done: 0, cancelled: 0 })
        assert.equal(dashboard.sales_by_day.length, 14)
        assert.ok(dashboard.sales_by_day.every((day) => day.revenue === 0 && day.orders === 0))
        assert.match(dashboard.sales_by_day[0].date, /^\d{4}-\d{2}-\d{2}$/)
        assert.ok(dashboard.sales_by_day.every((day, index, list) => index === 0 || list[index - 1].date < day.date))
        assert.deepEqual(dashboard.sales_by_category, [])
        assert.equal(dashboard.users_count, 3)
        assert.equal(dashboard.products_count, 96)
        assert.equal(dashboard.out_of_stock_count, 0)
        assert.equal(dashboard.low_stock_count, 0)
        assert.deepEqual(dashboard.low_stock, [])
        assert.equal(dashboard.reviews_count, 9)
        assert.equal(dashboard.rating_average, 4.6)
        assert.deepEqual(dashboard.top_products, [])
        assert.deepEqual(dashboard.recent_orders, [])
    })

    test("orders update revenue, average check, top products and recent orders", async () => {
        // demo: бутылка x2 (2580) + кроссовки x1 (6366) = 8946
        await demo.post("/basket/2/12", { product: 12, selected_count: 2 })
        await demo.post("/basket/2/7", { product: 7, selected_count: 1 })
        order1 = expectOk(await demo.post("/orders", checkoutData({ customer_name: "Демо" })), 201)

        // anna: лампа x1 (3141) + бутылка x3 (3870) = 7011
        await anna.post("/basket/3/5", { product: 5, selected_count: 1 })
        await anna.post("/basket/3/12", { product: 12, selected_count: 3 })
        order2 = expectOk(await anna.post("/orders", checkoutData({ customer_name: "Анна" })), 201)

        // anna: часы x1 (16711), затем отмена — не должна попасть в выручку и топ
        await anna.post("/basket/3/3", { product: 3, selected_count: 1 })
        order3 = expectOk(await anna.post("/orders", checkoutData({ customer_name: "Анна" })), 201)
        expectOk(await admin.put("/admin/orders", { _id: order3._id, status: "cancelled" }))

        assert.equal(order1.total, 8946)
        assert.equal(order2.total, 7011)
        assert.equal(order3.total, 16711)

        const dashboard = expectOk(await admin.get("/admin/overview"))
        assert.equal(dashboard.revenue, 15957)
        assert.equal(dashboard.active_orders_count, 2)
        assert.equal(dashboard.average_order, 7979)
        assert.equal(dashboard.orders_total, 3)
        assert.deepEqual(dashboard.orders_by_status, { new: 2, processing: 0, done: 0, cancelled: 1 })
        assert.deepEqual(dashboard.status_funnel, { created: 3, processing: 0, done: 0, cancelled: 1 })

        // Все заказы созданы сегодня: последний день графика содержит выручку двух неотменённых заказов
        const lastDay = dashboard.sales_by_day[dashboard.sales_by_day.length - 1]
        assert.equal(lastDay.revenue, 15957)
        assert.equal(lastDay.orders, 2)
        assert.deepEqual(dashboard.sales_by_day.slice(0, -1).map((day) => day.revenue), Array(13).fill(0))

        assert.deepEqual(dashboard.sales_by_category, [
            { name: "Спорт и отдых", title: "sport", quantity: 5, revenue: 6450 },
            { name: "Одежда и обувь", title: "clothes", quantity: 1, revenue: 6366 },
            { name: "Дом и кухня", title: "home", quantity: 1, revenue: 3141 }
        ])

        assert.deepEqual(dashboard.top_products, [
            { title: "Бутылка для воды Aqua 750 мл", quantity: 5, revenue: 6450 },
            { title: "Кроссовки Urban Run", quantity: 1, revenue: 6366 },
            { title: "Настольная лампа Lumen", quantity: 1, revenue: 3141 }
        ])

        assert.equal(dashboard.recent_orders.length, 3)
        assert.equal(dashboard.recent_orders[0]._id, order3._id)
        assert.equal(dashboard.recent_orders[0].status, "cancelled")
        assert.equal(dashboard.recent_orders[0].customer_name, "Анна")
        assert.equal(dashboard.recent_orders[0].items_count, 1)
        assert.equal(dashboard.recent_orders[1]._id, order2._id)
        assert.equal(dashboard.recent_orders[1].total, 7011)
        assert.equal(dashboard.recent_orders[1].items_count, 4)
        assert.equal(dashboard.recent_orders[2]._id, order1._id)
        assert.equal(dashboard.recent_orders[2].total, 8946)
        assert.equal(dashboard.recent_orders[2].items_count, 3)
    })

    test("low stock and out of stock are tracked separately", async () => {
        const products = expectOk(await admin.get("/admin/products"))
        const bottle = products.find((product) => product._id === 12)
        const headphones = products.find((product) => product._id === 2)

        expectOk(await admin.put("/admin/products", { ...bottle, count: 0 }))
        expectOk(await admin.put("/admin/products", { ...headphones, count: 3 }))

        let dashboard = expectOk(await admin.get("/admin/overview"))
        assert.equal(dashboard.out_of_stock_count, 1)
        assert.equal(dashboard.low_stock_count, 1)
        assert.equal(dashboard.low_stock.length, 2)
        assert.equal(dashboard.low_stock[0].title, "Бутылка для воды Aqua 750 мл")
        assert.equal(dashboard.low_stock[0].count, 0)
        assert.equal(dashboard.low_stock[1]._id, 2)
        assert.equal(dashboard.low_stock[1].count, 3)

        expectOk(await admin.put("/admin/products", { ...headphones, count: 6 }))
        dashboard = expectOk(await admin.get("/admin/overview"))
        assert.equal(dashboard.low_stock_count, 0)
        assert.equal(dashboard.low_stock.length, 1)
        assert.equal(dashboard.low_stock[0].title, "Бутылка для воды Aqua 750 мл")
        assert.equal(dashboard.out_of_stock_count, 1)
        assert.equal(dashboard.products_count, 96)
    })

    test("status changes keep revenue, cancellation recalculates it and the top", async () => {
        expectOk(await admin.put("/admin/orders", { _id: order1._id, status: "done" }))
        expectOk(await admin.put("/admin/orders", { _id: order2._id, status: "processing" }))

        let dashboard = expectOk(await admin.get("/admin/overview"))
        assert.deepEqual(dashboard.orders_by_status, { new: 0, processing: 1, done: 1, cancelled: 1 })
        assert.deepEqual(dashboard.status_funnel, { created: 3, processing: 2, done: 1, cancelled: 1 })
        assert.equal(dashboard.revenue, 15957)
        assert.equal(dashboard.average_order, 7979)
        assert.equal(dashboard.active_orders_count, 2)

        expectOk(await admin.put("/admin/orders", { _id: order1._id, status: "cancelled" }))

        dashboard = expectOk(await admin.get("/admin/overview"))
        assert.equal(dashboard.revenue, 7011)
        assert.equal(dashboard.average_order, 7011)
        assert.equal(dashboard.active_orders_count, 1)
        assert.deepEqual(dashboard.top_products, [
            { title: "Бутылка для воды Aqua 750 мл", quantity: 3, revenue: 3870 },
            { title: "Настольная лампа Lumen", quantity: 1, revenue: 3141 }
        ])
        assert.deepEqual(dashboard.orders_by_status, { new: 0, processing: 1, done: 0, cancelled: 2 })
        assert.deepEqual(dashboard.status_funnel, { created: 3, processing: 1, done: 0, cancelled: 2 })
        assert.deepEqual(dashboard.sales_by_category, [
            { name: "Спорт и отдых", title: "sport", quantity: 3, revenue: 3870 },
            { name: "Дом и кухня", title: "home", quantity: 1, revenue: 3141 }
        ])
        const lastDay = dashboard.sales_by_day[dashboard.sales_by_day.length - 1]
        assert.equal(lastDay.revenue, 7011)
        assert.equal(lastDay.orders, 1)
    })
})
