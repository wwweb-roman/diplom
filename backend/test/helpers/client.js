// HTTP-клиент для тестов: хранит cookie сессии (как браузер) и парсит JSON
const createClient = (baseUrl) => {
    let cookie = ""

    // json — тело JSON, form — FormData (multipart, Content-Type выставляет fetch)
    const send = async (method, urlPath, { json, form } = {}) => {
        const headers = {}
        if (json !== undefined) headers["Content-Type"] = "application/json"
        if (cookie) headers.Cookie = cookie

        const body = form !== undefined ? form : json !== undefined ? JSON.stringify(json) : undefined
        const res = await fetch(baseUrl + urlPath, { method, headers, body })

        const setCookies = res.headers.getSetCookie ? res.headers.getSetCookie() : []
        for (const item of setCookies) {
            const pair = item.split(";")[0]
            if (pair.startsWith("token=")) cookie = pair === "token=" ? "" : pair
        }

        const text = await res.text()
        let parsed
        try {
            parsed = JSON.parse(text)
        } catch {
            parsed = { raw: text }
        }

        return {
            status: res.status,
            json: parsed,
            setCookies,
            contentType: res.headers.get("content-type") || ""
        }
    }

    return {
        get: (urlPath) => send("GET", urlPath),
        post: (urlPath, body) => send("POST", urlPath, { json: body }),
        put: (urlPath, body) => send("PUT", urlPath, { json: body }),
        delete: (urlPath) => send("DELETE", urlPath),
        postForm: (urlPath, form) => send("POST", urlPath, { form }),
        putForm: (urlPath, form) => send("PUT", urlPath, { form }),
        request: (method, urlPath, body) => send(method, urlPath, body !== undefined ? { json: body } : {}),
        login: (login, password) => send("POST", "/login", { json: { login, password } }),
        register: (name, login, password, email) => send("POST", "/register", {
            json: {
                name,
                login,
                password,
                ...(email !== undefined ? { email } : {})
            }
        }),
        get cookie() {
            return cookie
        },
        set cookie(value) {
            cookie = value
        }
    }
}

const loginAs = async (baseUrl, login, password) => {
    const client = createClient(baseUrl)
    await client.login(login, password)
    return client
}

module.exports = { createClient, loginAs }
