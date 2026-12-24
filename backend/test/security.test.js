const { describe, test, before, after } = require("node:test")
const assert = require("node:assert/strict")
const express = require("express")
const { startTestServer } = require("./helpers/server")
const { createClient } = require("./helpers/client")
const { createRateLimiter } = require("../middlewares/rateLimiters")

let app
const ALLOWED_ORIGIN = "http://localhost:5173"

before(async () => {
    app = await startTestServer()
    await app.resetDatabase()
})

after(async () => {
    await app.close()
})

const request = (urlPath, options = {}) => fetch(app.baseUrl + urlPath, options)

describe("security headers and uploads", () => {
    test("API responses include helmet headers without x-powered-by", async () => {
        const res = await request("/products")
        assert.equal(res.status, 200)
        assert.equal(res.headers.get("x-powered-by"), null)
        assert.equal(res.headers.get("x-content-type-options"), "nosniff")
        assert.ok(res.headers.get("x-frame-options") || /frame-ancestors/.test(res.headers.get("content-security-policy") || ""))
        assert.match(res.headers.get("content-security-policy") || "", /default-src 'none'/)
    })

    test("uploaded and seed files are served with nosniff and cross-origin resource policy", async () => {
        const res = await request("/uploads/seed/smartphone-desk.jpg")
        assert.equal(res.status, 200)
        assert.equal(res.headers.get("x-content-type-options"), "nosniff")
        assert.equal(res.headers.get("cross-origin-resource-policy"), "cross-origin")
    })
})

describe("CORS and CSRF origin protection", () => {
    test("CORS allows only configured origins with credentials", async () => {
        const preflight = (origin) => request("/login", {
            method: "OPTIONS",
            headers: {
                Origin: origin,
                "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "content-type"
            }
        })

        const evil = await preflight("https://evil.example")
        assert.equal(evil.headers.get("access-control-allow-origin"), null)

        const allowed = await preflight(ALLOWED_ORIGIN)
        assert.equal(allowed.headers.get("access-control-allow-origin"), ALLOWED_ORIGIN)
        assert.equal(allowed.headers.get("access-control-allow-credentials"), "true")
    })

    test("state-changing request from a foreign Origin is rejected with 403", async () => {
        const evil = await request("/login", {
            method: "POST",
            headers: { "Content-Type": "application/json", Origin: "https://evil.example" },
            body: JSON.stringify({ login: "admin", password: "admin123" })
        })
        assert.equal(evil.status, 403)
        assert.equal((await evil.json()).error, "Запрос с недопустимого источника")

        const allowed = await request("/login", {
            method: "POST",
            headers: { "Content-Type": "application/json", Origin: ALLOWED_ORIGIN },
            body: JSON.stringify({ login: "admin", password: "admin123" })
        })
        assert.equal(allowed.status, 200)
        assert.equal(allowed.headers.get("access-control-allow-origin"), ALLOWED_ORIGIN)
        assert.equal((await allowed.json()).error, null)
    })

    test("regular user gets HTTP 403 on admin routes", async () => {
        const demo = createClient(app.baseUrl)
        await demo.login("demo", "demo123")
        const res = await demo.get("/admin/users")
        assert.equal(res.status, 403)
        assert.equal(res.json.error, "Access denied")
        assert.ok(!res.json.data)
    })
})

describe("rate limiter factory", () => {
    test("returns 429 with API error format after the limit is reached", async () => {
        const limiter = createRateLimiter({
            windowMs: 60_000,
            limit: 2,
            message: "Слишком много запросов",
            skip: () => false
        })
        const tiny = express()
        tiny.get("/limited", limiter, (req, res) => res.json({ error: null, data: "ok" }))

        const httpServer = await new Promise((resolve) => {
            const srv = tiny.listen(0, "127.0.0.1", () => resolve(srv))
        })
        const baseUrl = `http://127.0.0.1:${httpServer.address().port}`

        try {
            for (let i = 0; i < 2; i += 1) {
                const res = await fetch(`${baseUrl}/limited`)
                assert.equal(res.status, 200)
                assert.deepEqual(await res.json(), { error: null, data: "ok" })
            }

            const blocked = await fetch(`${baseUrl}/limited`)
            assert.equal(blocked.status, 429)
            assert.deepEqual(await blocked.json(), { error: "Слишком много запросов", data: null })
        } finally {
            await new Promise((resolve) => httpServer.close(resolve))
        }
    })
})
