const { describe, test, before, after } = require("node:test")
const assert = require("node:assert/strict")
const jwt = require("jsonwebtoken")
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

describe("session and 401 handling", () => {
    test("GET /me without cookie -> 401 JSON and clears token cookie", async () => {
        const guest = createClient(app.baseUrl)
        const res = await guest.get("/me")
        expectError(res, 401, "Unauthorized")
        assert.match(res.contentType, /application\/json/)
        assert.ok(res.setCookies.some((c) => /^token=;/.test(c)), "token cookie must be cleared")
    })

    test("protected routes without cookie -> 401 Unauthorized", async () => {
        const guest = createClient(app.baseUrl)
        for (const urlPath of ["/basket/1", "/favorites", "/orders", "/admin/users"]) {
            expectError(await guest.get(urlPath), 401, "Unauthorized")
        }
    })

    test("malformed token -> 401 and cookie cleared", async () => {
        const client = createClient(app.baseUrl)
        client.cookie = "token=garbage"
        const res = await client.get("/me")
        expectError(res, 401, "Unauthorized")
        assert.ok(res.setCookies.some((c) => /^token=;/.test(c)))
    })

    test("token signed with the old hardcoded secret or another secret -> 401", async () => {
        for (const secret of ["test", "wrong-secret"]) {
            const client = createClient(app.baseUrl)
            client.cookie = `token=${jwt.sign({ id: 1 }, secret)}`
            expectError(await client.get("/me"), 401, "Unauthorized")
        }
    })

    test("login cookie is HttpOnly and SameSite=Lax, session is not 30 days by default", async () => {
        const client = createClient(app.baseUrl)
        const res = await client.login("admin", "admin123")
        expectOk(res)
        const cookie = res.setCookies.find((value) => value.startsWith("token="))
        assert.ok(cookie)
        assert.match(cookie, /HttpOnly/i)
        assert.match(cookie, /SameSite=Lax/i)
        assert.match(cookie, /Path=\//i)
        const payload = jwt.decode(client.cookie.replace(/^token=/, ""))
        assert.ok(payload.exp - payload.iat <= 7 * 24 * 60 * 60)
    })

    test("token for non-existent user -> 401 'Authenticated user not found'", async () => {
        const client = createClient(app.baseUrl)
        client.cookie = `token=${jwt.sign({ id: 999999 }, process.env.JWT_SECRET)}`
        const res = await client.get("/me")
        expectError(res, 401, "Authenticated user not found")
        assert.ok(res.setCookies.some((c) => /^token=;/.test(c)))
    })

    test("token with non-numeric or legacy hex id -> 401 Unauthorized", async () => {
        for (const id of ["abc", "69f251c9dfe8dc524124206a"]) {
            const client = createClient(app.baseUrl)
            client.cookie = `token=${jwt.sign({ id }, process.env.JWT_SECRET)}`
            expectError(await client.get("/me"), 401, "Unauthorized")
        }
    })
})

describe("login and registration", () => {
    test("login returns user without password hash", async () => {
        const admin = createClient(app.baseUrl)
        const res = await admin.login("admin", "admin123")
        const user = expectOk(res)
        assert.equal(user.login, "admin")
        assert.equal(user.role, "0")
        assert.equal(typeof user._id, "number")
        assert.ok(!("password" in user))
        assert.ok(!("password_hash" in user))
        assert.equal(typeof user.createdAt, "string")
        assert.match(admin.cookie, /^token=/)
    })

    test("login with wrong password or unknown login -> same generic error", async () => {
        const client = createClient(app.baseUrl)
        expectError(await client.login("admin", "wrongpass"), 401, "Invalid login or password")
        expectError(await client.login("nobody", "whatever"), 401, "Invalid login or password")
        assert.equal(client.cookie, "")
    })

    test("login is available by e-mail (case-insensitive) as well as by login", async () => {
        const byEmail = createClient(app.baseUrl)
        const logged = expectOk(await byEmail.login("  DEMO@Shop.Test  ", "demo123"))
        assert.equal(logged.login, "demo")
        assert.equal(logged.role, "2")
        assert.match(byEmail.cookie, /^token=/)

        const wrong = createClient(app.baseUrl)
        expectError(await wrong.login("demo@shop.test", "wrongpass"), 401, "Invalid login or password")
    })

    test("registration validates name, login, e-mail and password on the server", async () => {
        const client = createClient(app.baseUrl)

        expectError(await client.register("A", "validlogin", "pass123"), 400, "Invalid name")
        expectError(await client.register("Valid Name", "ab", "pass123"), 400, "Invalid login")
        expectError(await client.register("Valid Name", "bad login", "pass123"), 400, "Invalid login")
        expectError(await client.register("Valid Name", "validlogin", ""), 400, "Password is empty")
        expectError(await client.register("Valid Name", "validlogin", "12345"), 400, "Password must be from 6 to 60 characters")
        expectError(await client.register("Valid Name", "validlogin", "a".repeat(61)), 400, "Password must be from 6 to 60 characters")
        expectError(await client.register("Valid Name", "validlogin", "pass123", "bad-email"), 400, "Invalid email")

        // Короткий пароль не должен создавать пользователя
        const check = createClient(app.baseUrl)
        expectError(await check.login("validlogin", "12345"), 401, "Invalid login or password")
    })

    test("GET /me returns current user, admin users list hides hashes", async () => {
        const admin = createClient(app.baseUrl)
        const logged = expectOk(await admin.login("admin", "admin123"))

        const me = expectOk(await admin.get("/me"))
        assert.equal(me.login, "admin")
        assert.equal(me._id, logged._id)
        assert.ok(!("password" in me))

        const users = expectOk(await admin.get("/admin/users"))
        assert.equal(users.length, 3)
        assert.ok(users.every((u) => !("password" in u) && !("password_hash" in u)))
    })

    test("register creates a user with a session and rejects duplicate login", async () => {
        const client = createClient(app.baseUrl)
        const created = expectOk(await client.register("Auth Test", "authtest", "pass123"))
        assert.equal(created.login, "authtest")
        assert.equal(created.role, "2")
        assert.ok(!("password" in created))
        assert.match(client.cookie, /^token=/)

        const me = expectOk(await client.get("/me"))
        assert.equal(me.login, "authtest")

        const duplicate = createClient(app.baseUrl)
        const res = await duplicate.register("Auth Test", "authtest", "pass123")
        assert.equal(res.json.error, "Login already exists")
        assert.equal(res.json.data, null)

        const noPassword = createClient(app.baseUrl)
        const bad = await noPassword.register("No Password", "nopass", "")
        assert.equal(bad.json.error, "Password is empty")
    })

    test("logout clears the cookie and invalidates the session", async () => {
        const admin = createClient(app.baseUrl)
        await admin.login("admin", "admin123")

        const res = await admin.post("/logout")
        expectOk(res)
        assert.ok(res.setCookies.some((c) => /^token=;/.test(c)))
        assert.equal(admin.cookie, "")
        expectError(await admin.get("/me"), 401, "Unauthorized")
    })
})

describe("admin user management", () => {
    let admin

    before(async () => {
        await app.resetDatabase()
        admin = createClient(app.baseUrl)
        await admin.login("admin", "admin123")
    })

    test("regular user cannot access admin routes", async () => {
        const demo = createClient(app.baseUrl)
        await demo.login("demo", "demo123")

        const res = await demo.get("/admin/users")
        assert.equal(res.json.error, "Access denied")
        assert.ok(!res.json.data)
        assert.equal((await demo.post("/admin/users", { name: "X", login: "x", password: "x", role: 0 })).json.error, "Access denied")
        assert.equal((await demo.delete("/admin/users/1")).json.error, "Access denied")
    })

    test("admin creates a user who can log in", async () => {
        const res = await admin.post("/admin/users", { name: "Edit Test", login: "edittest", password: "first123", role: 2 })
        const users = expectOk(res)
        assert.equal(users.length, 4)
        const editUser = users.find((u) => u.login === "edittest")
        assert.ok(editUser)
        assert.ok(!("password" in editUser))

        const client = createClient(app.baseUrl)
        expectOk(await client.login("edittest", "first123"))
    })

    test("editing with empty password keeps the old password", async () => {
        const users = expectOk(await admin.get("/admin/users"))
        const editUser = users.find((u) => u.login === "edittest")

        const res = await admin.put("/admin/users", { ...editUser, name: "Edit Test Two", password: "", role: 2 })
        const updated = expectOk(res).find((u) => u.login === "edittest")
        assert.equal(updated.name, "Edit Test Two")

        const client = createClient(app.baseUrl)
        expectOk(await client.login("edittest", "first123"))
    })

    test("editing with a new password and role changes credentials", async () => {
        const users = expectOk(await admin.get("/admin/users"))
        const editUser = users.find((u) => u.login === "edittest")

        const res = await admin.put("/admin/users", { ...editUser, name: "Edit Test Three", password: "second123", role: 1 })
        const updated = expectOk(res).find((u) => u.login === "edittest")
        assert.equal(updated.role, "1")
        assert.ok(!("password" in updated))

        const fresh = createClient(app.baseUrl)
        expectOk(await fresh.login("edittest", "second123"))

        const old = createClient(app.baseUrl)
        const failed = await old.login("edittest", "first123")
        assert.equal(failed.json.error, "Invalid login or password")
    })

    test("deleting a user removes them and invalidates their session", async () => {
        const users = expectOk(await admin.get("/admin/users"))
        const editUser = users.find((u) => u.login === "edittest")

        const client = createClient(app.baseUrl)
        await client.login("edittest", "second123")

        const deleted = expectOk(await admin.delete(`/admin/users/${editUser._id}`))
        assert.equal(deleted.length, 3)

        expectError(await client.get("/me"), 401, "Authenticated user not found")
    })
})
