const { describe, test, before, after } = require("node:test")
const assert = require("node:assert/strict")
const crypto = require("node:crypto")
const { startTestServer } = require("./helpers/server")
const { pool } = require("../db")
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

const getResetToken = (resetUrl) => new URL(resetUrl).searchParams.get("token")
const hashToken = (token) => crypto.createHash("sha256").update(token).digest("hex")

describe("password reset via email link", () => {
    let admin
    let demo
    let anna
    let firstToken
    let secondToken

    const requestReset = (email) => guest.post("/password-reset/request", { email })
    const loginAsClient = async (login, password) => {
        const client = createClient(app.baseUrl)
        await client.login(login, password)
        return client
    }
    const findUserId = async (login) => expectOk(await admin.get("/admin/users")).find((user) => user.login === login)._id

    before(async () => {
        await app.resetDatabase()
        admin = createClient(app.baseUrl)
        await admin.login("admin", "admin123")
        demo = createClient(app.baseUrl)
        await demo.login("demo", "demo123")
        anna = createClient(app.baseUrl)
        await anna.login("anna", "anna123")
    })

    test("seeded users have emails exposed in auth responses, profile and admin list", async () => {
        const demoLogin = createClient(app.baseUrl)
        const logged = expectOk(await demoLogin.login("demo", "demo123"))
        assert.equal(logged.email, "demo@shop.test")

        const me = expectOk(await demo.get("/me"))
        assert.equal(me.email, "demo@shop.test")
        assert.ok(!("password" in me))

        const users = expectOk(await admin.get("/admin/users"))
        assert.equal(users.length, 3)
        assert.deepEqual(
            users.map((user) => [user.login, user.email]).sort(),
            [["admin", "rroman2115@yandex.ru"], ["anna", "anna@shop.test"], ["demo", "demo@shop.test"]]
        )

        const updated = expectOk(await demo.put("/profile", { name: "Демо" }))
        assert.equal(updated.email, "demo@shop.test")
    })

    test("request validates email and does not reveal whether an address exists", async () => {
        expectError(await requestReset(""), 400, "Укажите e-mail")
        expectError(await requestReset("   "), 400, "Укажите e-mail")
        expectError(await guest.post("/password-reset/request", {}), 400, "Укажите e-mail")
        expectError(await requestReset("not-an-email"), 400, "Укажите корректный e-mail")

        const unknown = expectOk(await requestReset("unknown@shop.test"))
        assert.equal(unknown.message, "Если такой e-mail зарегистрирован, мы отправили инструкцию по сбросу пароля")
        assert.equal(unknown.reset_url, undefined)

        // e-mail ищется без учёта регистра и пробелов
        const response = expectOk(await requestReset("  DEMO@Shop.Test  "))
        assert.match(response.message, /Тестовый режим/)
        assert.match(response.reset_url, /^http:\/\/localhost:5173\/reset-password\?token=[a-f0-9]{64}$/)
        firstToken = getResetToken(response.reset_url)
        assert.equal(firstToken.length, 64)

        // в БД хранится только SHA-256 хеш токена, а не сам токен
        const { rows } = await pool.query(
            "SELECT token_hash, used_at, expires_at > now() AS is_fresh FROM password_resets WHERE user_id = 2 ORDER BY id DESC"
        )
        assert.equal(rows.length, 1)
        assert.equal(rows[0].token_hash, hashToken(firstToken))
        assert.notEqual(rows[0].token_hash, firstToken)
        assert.equal(rows[0].used_at, null)
        assert.equal(rows[0].is_fresh, true)
    })

    test("a new request invalidates the previous link; validate endpoint checks the token", async () => {
        const response = expectOk(await requestReset("demo@shop.test"))
        secondToken = getResetToken(response.reset_url)
        assert.notEqual(secondToken, firstToken)

        expectError(await guest.get(`/password-reset/${firstToken}`), 404, "Ссылка недействительна или устарела")

        const info = expectOk(await guest.get(`/password-reset/${secondToken}`))
        assert.deepEqual(info, { login: "demo", name: "Демо" })

        expectError(await guest.get("/password-reset/abc"), 404, "Ссылка недействительна или устарела")
        expectError(await guest.get(`/password-reset/${"f".repeat(64)}`), 404, "Ссылка недействительна или устарела")

        const { rows } = await pool.query("SELECT COUNT(*)::int AS count FROM password_resets WHERE user_id = 2 AND used_at IS NULL")
        assert.equal(rows[0].count, 1)
    })

    test("reset validates password and token", async () => {
        expectError(await guest.post(`/password-reset/${secondToken}`, { new_password: "" }), 400, "Введите новый пароль")
        expectError(await guest.post(`/password-reset/${secondToken}`, {}), 400, "Введите новый пароль")
        expectError(await guest.post(`/password-reset/${secondToken}`, { new_password: "12345" }), 400, "Пароль должен быть от 6 до 60 символов")
        expectError(await guest.post(`/password-reset/${secondToken}`, { new_password: "x".repeat(61) }), 400, "Пароль должен быть от 6 до 60 символов")

        expectError(await guest.post("/password-reset/abc", { new_password: "newpass123" }), 400, "Ссылка недействительна или устарела")
        expectError(await guest.post(`/password-reset/${"f".repeat(64)}`, { new_password: "newpass123" }), 400, "Ссылка недействительна или устарела")

        // после неудачных попыток ссылка и старый пароль всё ещё действуют
        assert.equal(expectOk(await guest.get(`/password-reset/${secondToken}`)).login, "demo")
        expectOk(await (await loginAsClient("demo", "demo123")).get("/me"))
    })

    test("successful reset changes the password and consumes the one-time link", async () => {
        const result = expectOk(await guest.post(`/password-reset/${secondToken}`, { new_password: "newpass123" }))
        assert.equal(result, null)

        expectError(await guest.get(`/password-reset/${secondToken}`), 404, "Ссылка недействительна или устарела")
        expectError(await guest.post(`/password-reset/${secondToken}`, { new_password: "another123" }), 400, "Ссылка недействительна или устарела")

        const oldPassword = createClient(app.baseUrl)
        expectError(await oldPassword.login("demo", "demo123"), 401, "Invalid login or password")

        const newPassword = createClient(app.baseUrl)
        const logged = expectOk(await newPassword.login("demo", "newpass123"))
        assert.equal(logged.login, "demo")
        assert.equal(logged.email, "demo@shop.test")

        // возвращаем исходный пароль через профиль
        expectOk(await newPassword.put("/profile/password", { current_password: "newpass123", new_password: "demo123" }))
        expectOk(await (await loginAsClient("demo", "demo123")).get("/me"))
    })

    test("changing password in profile invalidates pending reset links", async () => {
        const response = expectOk(await requestReset("demo@shop.test"))
        const pendingToken = getResetToken(response.reset_url)
        assert.equal(expectOk(await guest.get(`/password-reset/${pendingToken}`)).login, "demo")

        const client = await loginAsClient("demo", "demo123")
        expectOk(await client.put("/profile/password", { current_password: "demo123", new_password: "tempPass123" }))

        expectError(await guest.get(`/password-reset/${pendingToken}`), 404, "Ссылка недействительна или устарела")
        expectError(await guest.post(`/password-reset/${pendingToken}`, { new_password: "hacked123" }), 400, "Ссылка недействительна или устарела")

        expectOk(await client.put("/profile/password", { current_password: "tempPass123", new_password: "demo123" }))
    })

    test("expired reset links are rejected", async () => {
        const response = expectOk(await requestReset("demo@shop.test"))
        const expiredToken = getResetToken(response.reset_url)

        await pool.query(
            "UPDATE password_resets SET expires_at = now() - interval '1 minute' WHERE token_hash = $1",
            [hashToken(expiredToken)]
        )

        expectError(await guest.get(`/password-reset/${expiredToken}`), 404, "Ссылка недействительна или устарела")
        expectError(await guest.post(`/password-reset/${expiredToken}`, { new_password: "newpass123" }), 400, "Ссылка недействительна или устарела")
        expectOk(await (await loginAsClient("demo", "demo123")).get("/me"))
    })

    test("registration and admin user management support email", async () => {
        const client = createClient(app.baseUrl)
        const created = expectOk(await client.register("Email User", "emailuser", "pass123", "  Email.User@Shop.Test "))
        assert.equal(created.email, "email.user@shop.test")
        assert.equal(expectOk(await client.get("/me")).email, "email.user@shop.test")

        const duplicateEmail = await createClient(app.baseUrl).post("/register", {
            name: "Other User",
            login: "otheruser",
            email: "email.user@shop.test",
            password: "pass123"
        })
        assert.equal(duplicateEmail.json.error, "Email already exists")
        assert.equal(duplicateEmail.json.data, null)

        const invalidEmail = await createClient(app.baseUrl).post("/register", {
            name: "Bad Email",
            login: "bademail",
            email: "not-an-email",
            password: "pass123"
        })
        assert.equal(invalidEmail.json.error, "Invalid email")

        const withoutEmail = expectOk(await createClient(app.baseUrl).register("No Email", "noemail", "pass123"))
        assert.equal(withoutEmail.email, "")

        // админ создаёт и редактирует пользователя с e-mail
        const invalidAdminUser = await admin.post("/admin/users", { name: "Admin Email", login: "adminemail", email: "bad", password: "pass123", role: 2 })
        assert.equal(invalidAdminUser.json.error, "Invalid email")

        const adminUserList = expectOk(await admin.post("/admin/users", {
            name: "Admin Email",
            login: "adminemail",
            email: " Admin.Email@Shop.Test ",
            password: "pass123",
            role: 2
        }))
        const adminUser = adminUserList.find((user) => user.login === "adminemail")
        assert.equal(adminUser.email, "admin.email@shop.test")

        // без поля email в запросе e-mail сохраняется
        const withoutEmailField = { ...adminUser }
        delete withoutEmailField.email
        let updatedList = expectOk(await admin.put("/admin/users", { ...withoutEmailField, name: "Admin Email Two" }))
        assert.equal(updatedList.find((user) => user._id === adminUser._id).email, "admin.email@shop.test")

        updatedList = expectOk(await admin.put("/admin/users", { ...adminUser, email: "admin2@shop.test" }))
        assert.equal(updatedList.find((user) => user._id === adminUser._id).email, "admin2@shop.test")

        const duplicateAdminEmail = await admin.put("/admin/users", { ...adminUser, email: "demo@shop.test" })
        assert.equal(duplicateAdminEmail.json.error, "Email already exists")
    })

    test("deleting a user removes their reset tokens", async () => {
        const client = createClient(app.baseUrl)
        const user = expectOk(await client.register("Reset Temp", "resettemp", "pass123", "resettemp@shop.test"))
        const response = expectOk(await requestReset("resettemp@shop.test"))
        const token = getResetToken(response.reset_url)
        assert.equal(expectOk(await guest.get(`/password-reset/${token}`)).login, "resettemp")

        expectOk(await admin.delete(`/admin/users/${user._id}`))

        const { rows } = await pool.query("SELECT COUNT(*)::int AS count FROM password_resets WHERE user_id = $1", [user._id])
        assert.equal(rows[0].count, 0)
        expectError(await guest.get(`/password-reset/${token}`), 404, "Ссылка недействительна или устарела")
    })
})
