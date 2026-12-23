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

describe("order email notifications: templates, test mode and journal", () => {
    let admin
    let demo
    let anna
    let demoOrder

    const getLog = async () => expectOk(await admin.get("/admin/emails"))

    before(async () => {
        await app.resetDatabase()
        admin = createClient(app.baseUrl)
        await admin.login("admin", "admin123")
        demo = createClient(app.baseUrl)
        await demo.login("demo", "demo123")
        anna = createClient(app.baseUrl)
        await anna.login("anna", "anna123")
    })

    test("email sections require admin rights and expose default templates", async () => {
        expectError(await guest.get("/admin/email-templates"), 401, "Unauthorized")
        expectError(await guest.get("/admin/emails"), 401, "Unauthorized")

        const asDemoTemplates = await demo.get("/admin/email-templates")
        assert.equal(asDemoTemplates.json.error, "Access denied")
        const asDemoLog = await demo.get("/admin/emails")
        assert.equal(asDemoLog.json.error, "Access denied")
        const asDemoPut = await demo.put("/admin/email-templates", { key: "order_created", subject: "x", body: "y" })
        assert.equal(asDemoPut.json.error, "Access denied")

        const templates = expectOk(await admin.get("/admin/email-templates"))
        assert.deepEqual(templates.map((template) => template.key), [
            "order_created",
            "order_processing",
            "order_done",
            "order_cancelled"
        ])
        assert.deepEqual(templates.map((template) => template.name), [
            "Заказ оформлен",
            "Заказ передан в доставку",
            "Заказ выполнен",
            "Заказ отменён"
        ])
        assert.ok(templates.every((template) => template.subject.length > 0 && template.body.includes("{{name}}")))

        const created = templates.find((template) => template.key === "order_created")
        assert.ok(created.subject.includes("{{order_id}}"))
        assert.ok(created.body.includes("{{order_items}}"))
        assert.ok(created.body.includes("{{order_total}}"))

        assert.deepEqual(expectOk(await admin.get("/admin/emails")), [])
    })

    test("order creation writes a test-mode email with items, total and pickup address", async () => {
        await demo.post("/basket/2/12", { product: 12, selected_count: 2 })
        await demo.post("/basket/2/7", { product: 7, selected_count: 1 })
        demoOrder = expectOk(await demo.post("/orders", checkoutData({ customer_name: "Демо" })), 201)

        const log = await getLog()
        assert.equal(log.length, 1)

        const email = log[0]
        assert.equal(email.template_key, "order_created")
        assert.equal(email.recipient, "demo@shop.test")
        assert.equal(email.status, "test")
        assert.equal(email.order_id, demoOrder._id)
        assert.equal(email.error, "")
        assert.equal(email.subject, `Заказ №${demoOrder._id} оформлен`)
        assert.ok(email.body.includes("Здравствуйте, Демо!"))
        assert.match(email.body, /8\s946\s₽/)
        assert.match(email.body, /Бутылка для воды Aqua 750 мл × 2 — 2\s580\s₽/)
        assert.match(email.body, /Кроссовки Urban Run × 1 — 6\s366\s₽/)
        assert.ok(email.body.includes("Самовывоз: г. Москва, ул. Тверская, 1"))
        assert.ok(!email.body.includes("{{"), "all placeholders must be substituted")
        assert.ok(email.createdAt)
    })

    test("admin status changes send processing, done and cancelled emails without duplicates", async () => {
        // «В обработке» — письмо «передан в доставку»
        expectOk(await admin.put("/admin/orders", { _id: demoOrder._id, status: "processing" }))
        let log = await getLog()
        assert.equal(log.length, 2)
        assert.equal(log[0].template_key, "order_processing")
        assert.equal(log[0].recipient, "demo@shop.test")
        assert.equal(log[0].status, "test")
        assert.equal(log[0].subject, `Заказ №${demoOrder._id} передан в доставку`)
        assert.ok(log[0].body.includes("передан в доставку"))
        assert.ok(log[0].body.includes("Самовывоз: г. Москва, ул. Тверская, 1"))

        expectOk(await admin.put("/admin/orders", { _id: demoOrder._id, status: "done" }))
        log = await getLog()
        assert.equal(log.length, 3)
        assert.equal(log[0].template_key, "order_done")
        assert.equal(log[0].subject, `Заказ №${demoOrder._id} выполнен`)
        assert.ok(log[0].body.includes("выполнен"))

        // Повторная установка того же статуса письма не создаёт
        expectOk(await admin.put("/admin/orders", { _id: demoOrder._id, status: "done" }))
        assert.equal((await getLog()).length, 3)

        // Отмена администратором
        expectOk(await admin.put("/admin/orders", { _id: demoOrder._id, status: "cancelled" }))
        log = await getLog()
        assert.equal(log.length, 4)
        assert.equal(log[0].template_key, "order_cancelled")
        assert.equal(log[0].subject, `Заказ №${demoOrder._id} отменён`)
        assert.ok(log[0].body.includes("отменён"))
        assert.ok(log[0].body.includes("возврат средств"))
    })

    test("courier delivery appears in the email and customer cancellation sends a cancelled email", async () => {
        await anna.post("/basket/3/5", { product: 5, selected_count: 1 })
        const courierOrder = expectOk(await anna.post("/orders", checkoutData({
            customer_name: "Анна",
            delivery_method: "courier",
            city: "Москва",
            address: "ул. Арбат, 5"
        })), 201)

        let log = await getLog()
        assert.equal(log.length, 5)
        assert.equal(log[0].template_key, "order_created")
        assert.equal(log[0].recipient, "anna@shop.test")
        assert.equal(log[0].order_id, courierOrder._id)
        assert.ok(log[0].body.includes("Доставка курьером: Москва, ул. Арбат, 5"))
        assert.match(log[0].body, /3\s640\s₽/)

        const cancelled = expectOk(await anna.post(`/orders/${courierOrder._id}/cancel`, { reason: "Передумала" }))
        assert.equal(cancelled.status, "cancelled")

        log = await getLog()
        assert.equal(log.length, 6)
        assert.equal(log[0].template_key, "order_cancelled")
        assert.equal(log[0].recipient, "anna@shop.test")
        assert.equal(log[0].order_id, courierOrder._id)
        assert.equal(log[0].subject, `Заказ №${courierOrder._id} отменён`)
        assert.ok(log[0].body.includes("Здравствуйте, Анна!"))
    })

    test("admin can edit templates and the next email uses the updated subject and body", async () => {
        const templates = expectOk(await admin.put("/admin/email-templates", {
            key: "order_created",
            subject: "Спасибо за заказ №{{order_id}}!",
            body: "{{name}}, ваш заказ на {{order_total}} принят.\n{{order_items}}\n{{delivery}}\nСтатус: {{order_status}}"
        }))
        const updated = templates.find((template) => template.key === "order_created")
        assert.equal(updated.subject, "Спасибо за заказ №{{order_id}}!")
        assert.ok(updated.body.startsWith("{{name}}, ваш заказ"))
        assert.ok(updated.updatedAt)

        // Остальные шаблоны не изменились
        assert.ok(templates.find((template) => template.key === "order_processing").subject.includes("передан в доставку"))

        await demo.post("/basket/2/3", { product: 3, selected_count: 1 })
        const newOrder = expectOk(await demo.post("/orders", checkoutData({ customer_name: "Демо" })), 201)

        const log = await getLog()
        assert.equal(log.length, 7)
        const email = log[0]
        assert.equal(email.order_id, newOrder._id)
        assert.equal(email.template_key, "order_created")
        assert.equal(email.subject, `Спасибо за заказ №${newOrder._id}!`)
        assert.ok(email.body.startsWith("Демо, ваш заказ на "))
        assert.match(email.body, /16\s711\s₽/)
        assert.ok(email.body.includes("Статус: Новый"))
        assert.ok(!email.body.includes("{{"))
    })

    test("template update validates key, subject and body", async () => {
        const missing = await admin.put("/admin/email-templates", { key: "unknown", subject: "x", body: "y" })
        expectError(missing, 404, "Шаблон письма не найден")

        const emptySubject = await admin.put("/admin/email-templates", { key: "order_done", subject: "   ", body: "y" })
        expectError(emptySubject, 400, "Укажите тему письма")

        const longSubject = await admin.put("/admin/email-templates", { key: "order_done", subject: "a".repeat(201), body: "y" })
        expectError(longSubject, 400, "Тема письма не длиннее 200 символов")

        const emptyBody = await admin.put("/admin/email-templates", { key: "order_done", subject: "Тема", body: " " })
        expectError(emptyBody, 400, "Укажите текст письма")

        const longBody = await admin.put("/admin/email-templates", { key: "order_done", subject: "Тема", body: "a".repeat(5001) })
        expectError(longBody, 400, "Текст письма не длиннее 5000 символов")

        // После ошибок шаблон не изменился
        const templates = expectOk(await admin.get("/admin/email-templates"))
        assert.equal(templates.find((template) => template.key === "order_done").subject, "Заказ №{{order_id}} выполнен")
    })
})
