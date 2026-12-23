const crypto = require("crypto")
const bcrypt = require("bcrypt")
const { query, withTransaction } = require("../db")
const mailer = require("../helpers/mailer")

class PasswordResetError extends Error {
    constructor(message, status) {
        super(message)
        this.status = status
    }
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const TOKEN_REGEX = /^[a-f0-9]{64}$/
const GENERIC_MESSAGE = "Если такой e-mail зарегистрирован, мы отправили инструкцию по сбросу пароля"
const INVALID_LINK_MESSAGE = "Ссылка недействительна или устарела"

const getClientUrl = () => (process.env.CLIENT_URL || "http://localhost:5173").replace(/\/+$/, "")

const getTtlMinutes = () => {
    const value = Number(process.env.PASSWORD_RESET_TTL_MINUTES)
    return Number.isFinite(value) && value > 0 ? Math.floor(value) : 60
}

const hashToken = (token) => crypto.createHash("sha256").update(token).digest("hex")

// Запрос ссылки для сброса пароля. Ответ не раскрывает, зарегистрирован ли e-mail.
const requestPasswordReset = async (data = {}) => {
    const email = typeof data.email === "string" ? data.email.trim().toLowerCase() : ""
    if (!email) throw new PasswordResetError("Укажите e-mail", 400)
    if (!EMAIL_REGEX.test(email)) throw new PasswordResetError("Укажите корректный e-mail", 400)

    const { rows } = await query(
        "SELECT id, name, login, email FROM users WHERE LOWER(email) = $1",
        [email]
    )
    const user = rows[0]
    if (!user) return { message: GENERIC_MESSAGE }

    const token = crypto.randomBytes(32).toString("hex")
    const tokenHash = hashToken(token)
    const ttlMinutes = getTtlMinutes()

    // Новая ссылка отменяет все предыдущие незавершённые сбросы пользователя
    await withTransaction(async (client) => {
        await client.query(
            "UPDATE password_resets SET used_at = now() WHERE user_id = $1 AND used_at IS NULL",
            [user.id]
        )
        await client.query(
            `INSERT INTO password_resets (user_id, token_hash, expires_at)
             VALUES ($1, $2, now() + make_interval(mins => $3::int))`,
            [user.id, tokenHash, ttlMinutes]
        )
    })

    const resetUrl = `${getClientUrl()}/reset-password?token=${token}`

    let delivery
    try {
        delivery = await mailer.sendPasswordResetEmail({ to: user.email, name: user.name, resetUrl, ttlMinutes })
    } catch {
        throw new PasswordResetError("Не удалось отправить письмо. Попробуйте позже", 502)
    }

    if (delivery.delivered) {
        return { message: "Письмо со ссылкой для сброса пароля отправлено на указанный e-mail" }
    }

    // Тестовый режим без SMTP: ссылка пишется в лог и возвращается в ответе
    console.log(`[password-reset] Ссылка для ${user.email}: ${resetUrl}`)
    return {
        message: "Тестовый режим: письмо не отправляется. Ссылка для сброса пароля сформирована.",
        reset_url: resetUrl
    }
}

const findResetRow = async (executor, token) => {
    const { rows } = await executor.query(
        `SELECT pr.*, u.login, u.name
         FROM password_resets pr
         JOIN users u ON u.id = pr.user_id
         WHERE pr.token_hash = $1 AND pr.used_at IS NULL AND pr.expires_at > now()`,
        [hashToken(token)]
    )
    return rows[0]
}

// Проверка ссылки перед показом формы нового пароля
const validateResetToken = async (token) => {
    if (typeof token !== "string" || !TOKEN_REGEX.test(token)) {
        throw new PasswordResetError(INVALID_LINK_MESSAGE, 404)
    }
    const row = await findResetRow({ query }, token)
    if (!row) throw new PasswordResetError(INVALID_LINK_MESSAGE, 404)
    return { login: row.login, name: row.name }
}

// Установка нового пароля по одноразовой ссылке
const resetPassword = async (token, data = {}) => {
    if (typeof token !== "string" || !TOKEN_REGEX.test(token)) {
        throw new PasswordResetError(INVALID_LINK_MESSAGE, 400)
    }

    const newPassword = typeof data.new_password === "string" ? data.new_password : ""
    if (!newPassword) throw new PasswordResetError("Введите новый пароль", 400)
    if (newPassword.length < 6 || newPassword.length > 60) {
        throw new PasswordResetError("Пароль должен быть от 6 до 60 символов", 400)
    }

    const passwordHash = await bcrypt.hash(newPassword, 10)

    await withTransaction(async (client) => {
        const tokenHash = hashToken(token)
        const { rows } = await client.query(
            `SELECT pr.*
             FROM password_resets pr
             WHERE pr.token_hash = $1 AND pr.used_at IS NULL AND pr.expires_at > now()
             FOR UPDATE`,
            [tokenHash]
        )
        const reset = rows[0]
        if (!reset) throw new PasswordResetError(INVALID_LINK_MESSAGE, 400)

        await client.query(
            "UPDATE users SET password_hash = $1, updated_at = now() WHERE id = $2",
            [passwordHash, reset.user_id]
        )
        await client.query(
            "UPDATE password_resets SET used_at = now() WHERE user_id = $1 AND used_at IS NULL",
            [reset.user_id]
        )
    })

    return null
}

module.exports = {
    requestPasswordReset,
    validateResetToken,
    resetPassword,
    PasswordResetError
}
