// По умолчанию API живёт на том же хосте, что и фронтенд, но на порту 3000:
// localhost:5173 → localhost:3000, 192.168.1.101:5173 → 192.168.1.101:3000.
// Так cookie сессии остаются same-site и при открытии по localhost, и по IP, и в APK.
// Для отдельного домена API задайте VITE_API_URL.
export const getDefaultApiUrl = (location = typeof window !== "undefined" ? window.location : null) => {
    if (location?.hostname) {
        const protocol = location.protocol === "https:" ? "https:" : "http:"
        return `${protocol}//${location.hostname}:3000`
    }
    return "http://localhost:3000"
}

export const API_URL = import.meta.env.VITE_API_URL || getDefaultApiUrl()

// Ссылка на скачивание Android-приложения (endpoint backend отдаёт актуальный APK)
export const ANDROID_APK_PATH = "/downloads/vitrina-android.apk"
export const getAndroidApkUrl = () => `${String(API_URL).replace(/\/+$/, "")}${ANDROID_APK_PATH}`

// Единая обёртка над fetch: всегда возвращает { error, data, status }
export const request = async (path, options = {}) => {
    let response
    try {
        response = await fetch(`${API_URL}${path}`, {
            credentials: "include",
            ...options
        })
    } catch {
        return { error: "Server is unavailable", data: null, status: 0 }
    }

    let payload
    try {
        payload = await response.json()
    } catch {
        payload = { error: `Server error (${response.status})`, data: null }
    }

    return { error: null, data: null, ...payload, status: response.status }
}

export const jsonRequest = (path, method, data) => request(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data)
})

// multipart/form-data: Content-Type с boundary браузер выставит сам
export const formRequest = (path, method, formData) => request(path, {
    method,
    body: formData
})
