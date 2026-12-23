// HTTP-клиент для тестов: хранит cookie сессии (как браузер) и парсит JSON
const createClient = (baseUrl) => {
    let cookie = ""

    const request = async (method, urlPath, body) => {
        const headers = {}
        if (body !== undefined) headers["Content-Type"] = "application/json"
        if (cookie) headers.Cookie = cookie

        const res = await fetch(baseUrl + urlPath, {
            method,
            headers,
            body: body !== undefined ? JSON.stringify(body) : undefined
        })

        const setCookies = res.headers.getSetCookie ? res.headers.getSetCookie() : []
        for (const item of setCookies) {
            const pair = item.split(";")[0]
            if (pair.startsWith("token=")) cookie = pair === "token=" ? "" : pair
        }

        const text = await res.text()
        let json
        try {
            json = JSON.parse(text)
        } catch {
            json = { raw: text }
        }

        return { status: res.status, json, setCookies, contentType: res.headers.get("content-type") || "" }
    }

    return {
        get: (urlPath) => request("GET", urlPath),
        post: (urlPath, body) => request("POST", urlPath, body),
        put: (urlPath, body) => request("PUT", urlPath, body),
        delete: (urlPath) => request("DELETE", urlPath),
        request,
        login: (login, password) => request("POST", "/login", { login, password }),
        register: (name, login, password, email) => request("POST", "/register", {
            name,
            login,
            password,
            ...(email !== undefined ? { email } : {})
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
