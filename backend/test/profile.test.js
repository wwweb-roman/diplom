const { describe, test, before, after } = require("node:test")
const assert = require("node:assert/strict")
const { startTestServer } = require("./helpers/server")
const { createClient } = require("./helpers/client")
const { expectError, expectOk } = require("./helpers/assert")

let app

before(async () => {
    app = await startTestServer()
})

after(async () => {
    await app.close()
})

describe("profile: name and password", () => {
    let demo

    before(async () => {
        await app.resetDatabase()
        demo = createClient(app.baseUrl)
        await demo.login("demo", "demo123")
    })

    test("profile endpoints require authentication", async () => {
        const guest = createClient(app.baseUrl)
        expectError(await guest.put("/profile", { name: "Тест" }), 401, "Unauthorized")
        expectError(await guest.put("/profile/password", { current_password: "x", new_password: "yyyyyy" }), 401, "Unauthorized")
    })

    test("GET /me exposes createdAt and hides the password", async () => {
        const me = expectOk(await demo.get("/me"))
        assert.equal(me.name, "Демо")
        assert.equal(typeof me.createdAt, "string")
        assert.ok(!("password" in me) && !("password_hash" in me))
    })

    test("PUT /profile updates the name in profile, reviews and admin list", async () => {
        const res = await demo.put("/profile", { name: "  Демо Пользователь  " })
        const user = expectOk(res)
        assert.equal(user.name, "Демо Пользователь")
        assert.equal(user.login, "demo")
        assert.equal(user.role, "2")
        assert.ok(!("password" in user))

        assert.equal(expectOk(await demo.get("/me")).name, "Демо Пользователь")

        const reviews = expectOk(await demo.get("/product/1/reviews"))
        const demoReview = reviews.reviews.find((review) => review.user === 2)
        assert.equal(demoReview.author_name, "Демо Пользователь")

        const admin = createClient(app.baseUrl)
        await admin.login("admin", "admin123")
        const users = expectOk(await admin.get("/admin/users"))
        assert.equal(users.find((u) => u.login === "demo").name, "Демо Пользователь")
    })

    test("PUT /profile validates the name", async () => {
        expectError(await demo.put("/profile", { name: "" }), 400, /Укажите имя/)
        expectError(await demo.put("/profile", { name: "A" }), 400, /Укажите имя/)
        expectError(await demo.put("/profile", { name: "Имя 123" }), 400, /Укажите имя/)
        expectError(await demo.put("/profile", { name: "x".repeat(101) }), 400, /Укажите имя/)
        expectError(await demo.put("/profile", {}), 400, /Укажите имя/)
    })

    test("name with hyphen is accepted and restoring the old name updates reviews", async () => {
        assert.equal(expectOk(await demo.put("/profile", { name: "Анна-Мария" })).name, "Анна-Мария")
        assert.equal(expectOk(await demo.put("/profile", { name: "Демо" })).name, "Демо")

        const reviews = expectOk(await demo.get("/product/1/reviews"))
        assert.equal(reviews.reviews.find((review) => review.user === 2).author_name, "Демо")
    })

    test("PUT /profile/password validates input and the current password", async () => {
        expectError(await demo.put("/profile/password", { current_password: "", new_password: "newpass123" }), 400, "Введите текущий пароль")
        expectError(await demo.put("/profile/password", { current_password: "demo123", new_password: "" }), 400, "Введите новый пароль")
        expectError(await demo.put("/profile/password", { current_password: "demo123", new_password: "12345" }), 400, "Новый пароль должен быть от 6 до 60 символов")
        expectError(await demo.put("/profile/password", { current_password: "demo123", new_password: "demo123" }), 400, "Новый пароль должен отличаться от текущего")
        expectError(await demo.put("/profile/password", { current_password: "wrongpass", new_password: "newpass123" }), 400, "Неверный текущий пароль")
    })

    test("changing the password replaces credentials and keeps the session", async () => {
        const res = await demo.put("/profile/password", { current_password: "demo123", new_password: "newpass123" })
        expectOk(res)
        assert.equal(res.json.data, null)

        const oldPassword = createClient(app.baseUrl)
        expectError(await oldPassword.login("demo", "demo123"), 401, "Invalid login or password")

        const newPassword = createClient(app.baseUrl)
        const logged = expectOk(await newPassword.login("demo", "newpass123"))
        assert.equal(logged.login, "demo")

        // Возвращаем исходный пароль уже под новым токеном
        expectOk(await newPassword.put("/profile/password", { current_password: "newpass123", new_password: "demo123" }))

        const restored = createClient(app.baseUrl)
        expectOk(await restored.login("demo", "demo123"))
    })

    test("a freshly registered user can change name and password", async () => {
        const fresh = createClient(app.baseUrl)
        await fresh.register("Profile User", "profiletest", "pass123")

        assert.equal(expectOk(await fresh.put("/profile", { name: "Новый Профиль" })).name, "Новый Профиль")
        expectOk(await fresh.put("/profile/password", { current_password: "pass123", new_password: "strong456" }))

        const login = createClient(app.baseUrl)
        const user = expectOk(await login.login("profiletest", "strong456"))
        assert.equal(user.login, "profiletest")
    })
})
