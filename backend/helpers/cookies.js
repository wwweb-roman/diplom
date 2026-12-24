// Единые настройки auth-cookie: httpOnly + SameSite=Lax + Secure в production/по флагу.
// SameSite=Lax не даёт браузеру отправлять cookie с межсайтовых POST-запросов (базовая защита от CSRF).
const SESSION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000

const isSecureCookie = () => process.env.COOKIE_SECURE === "true" || process.env.NODE_ENV === "production"

const baseAuthCookieOptions = () => ({
    httpOnly: true,
    sameSite: "lax",
    secure: isSecureCookie(),
    path: "/"
})

const authCookieOptions = () => ({
    ...baseAuthCookieOptions(),
    maxAge: SESSION_MAX_AGE_MS
})

const clearAuthCookie = (res) => res.clearCookie("token", baseAuthCookieOptions())

module.exports = { authCookieOptions, clearAuthCookie }
