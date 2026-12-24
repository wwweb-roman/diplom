const bcrypt = require("bcrypt")
const { query, withTransaction } = require("../db")
const { mapUser } = require("../helpers/mappers")
const { generate } = require("../helpers/token")

const isUniqueViolation = (e) => e.code === "23505"

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const NAME_REGEX = /^[a-zA-Zа-яА-ЯёЁ\s-]+$/
const LOGIN_REGEX = /^\w+$/
const PASSWORD_MIN = 6
const PASSWORD_MAX = 60
const ROLE_VALUES = [0, 1, 2]

const normalizeEmail = (value) => (typeof value === "string" ? value.trim().toLowerCase() : "")

const validateEmail = (email) => {
    if (email && (email.length > 100 || !EMAIL_REGEX.test(email))) throw new Error("Invalid email")
    return email || null
}

const validateName = (value) => {
    const name = typeof value === "string" ? value.trim() : ""
    if (name.length < 3 || name.length > 20 || !NAME_REGEX.test(name)) throw new Error("Invalid name")
    return name
}

const validateLogin = (value) => {
    const login = typeof value === "string" ? value.trim() : ""
    if (login.length < 3 || login.length > 20 || !LOGIN_REGEX.test(login)) throw new Error("Invalid login")
    return login
}

const validatePassword = (value) => {
    const password = typeof value === "string" ? value : ""
    if (!password) throw new Error("Password is empty")
    if (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX) {
        throw new Error("Password must be from 6 to 60 characters")
    }
    return password
}

const validateRole = (value) => {
    const role = Number(value)
    if (!Number.isInteger(role) || !ROLE_VALUES.includes(role)) throw new Error("Invalid role")
    return role
}

// Уникальность e-mail обеспечивает индекс idx_users_email_lower
const isEmailViolation = (e) => isUniqueViolation(e) && String(e.constraint || "").includes("email")

const register = async (req) => {
    const safeBody = req.body || {}
    const name = validateName(safeBody.name)
    const login = validateLogin(safeBody.login)
    const password = validatePassword(safeBody.password)
    const email = validateEmail(normalizeEmail(safeBody.email))

    const passwordHash = await bcrypt.hash(password, 10)

    return withTransaction(async (client) => {
        let user
        try {
            const { rows } = await client.query(
                "INSERT INTO users (name, login, email, password_hash, role) VALUES ($1, $2, $3, $4, $5) RETURNING *",
                [name, login, email, passwordHash, 2]
            )
            user = rows[0]
        } catch (e) {
            if (isEmailViolation(e)) throw new Error("Email already exists")
            if (isUniqueViolation(e)) throw new Error("Login already exists")
            throw e
        }

        await client.query("INSERT INTO baskets (user_id) VALUES ($1)", [user.id])

        return { user: mapUser(user), token: generate({ id: user.id }) }
    })
}

const INVALID_CREDENTIALS = "Invalid login or password"

const login = async (req) => {
    const safeBody = req.body || {}
    const rawIdentifier = typeof safeBody.login === "string" ? safeBody.login.trim() : ""
    const password = typeof safeBody.password === "string" ? safeBody.password : ""

    if (!rawIdentifier || !password) throw new Error(INVALID_CREDENTIALS)

    // Войти можно по логину или по e-mail (регистр e-mail не важен)
    const { rows } = await query(
        `SELECT * FROM users
         WHERE login = $1 OR (email IS NOT NULL AND LOWER(email) = LOWER($1))
         ORDER BY (login = $1) DESC
         LIMIT 1`,
        [rawIdentifier]
    )
    const user = rows[0]

    // Одинаковый текст для «нет такого пользователя» и «неверный пароль»,
    // чтобы нельзя было перебором узнать существующие логины
    if (!user) throw new Error(INVALID_CREDENTIALS)

    const isPasswordMatch = await bcrypt.compare(password, user.password_hash)

    if (!isPasswordMatch) throw new Error(INVALID_CREDENTIALS)

    await query(
        "INSERT INTO baskets (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING",
        [user.id]
    )

    return { token: generate({ id: user.id }), user: mapUser(user) }
}

const getUsers = async () => {
    const { rows } = await query("SELECT * FROM users ORDER BY id")
    return rows.map(mapUser)
}

const addUsers = async (data = {}) => {
    const name = validateName(data.name)
    const login = validateLogin(data.login)
    const password = validatePassword(data.password)
    const email = validateEmail(normalizeEmail(data.email))
    const role = validateRole(data.role)

    const passwordHash = await bcrypt.hash(password, 10)

    try {
        await withTransaction(async (client) => {
            const { rows } = await client.query(
                "INSERT INTO users (name, login, email, password_hash, role) VALUES ($1, $2, $3, $4, $5) RETURNING id",
                [name, login, email, passwordHash, role]
            )
            await client.query("INSERT INTO baskets (user_id) VALUES ($1)", [rows[0].id])
        })
    } catch (e) {
        if (isEmailViolation(e)) throw new Error("Email already exists")
        if (isUniqueViolation(e)) throw new Error("Login already exists")
        throw e
    }

    return await getUsers()
}

const updateUser = async (data = {}) => {
    const { _id } = data
    const name = validateName(data.name)
    const login = validateLogin(data.login)
    const role = validateRole(data.role)
    const { password } = data

    // Если поле email не передано (старый клиент), сохраняем текущий e-mail
    const existingRes = await query("SELECT email FROM users WHERE id = $1", [_id])
    let email = existingRes.rows[0]?.email || null
    if (data.email !== undefined) {
        email = validateEmail(normalizeEmail(data.email))
    }

    // В форме редактирования поле password может содержать уже готовый bcrypt-хеш —
    // такой хеш сохраняем как есть, а новый пароль проверяем и хешируем.
    let passwordHash = null
    if (password) {
        passwordHash = /^\$2[aby]\$/.test(password)
            ? password
            : await bcrypt.hash(validatePassword(password), 10)
    }

    try {
        await query(
            `UPDATE users
             SET name = $1, login = $2, role = $3, email = $4,
                 password_hash = COALESCE($5, password_hash),
                 updated_at = now()
             WHERE id = $6`,
            [name, login, role, email, passwordHash, _id]
        )
    } catch (e) {
        if (isEmailViolation(e)) throw new Error("Email already exists")
        if (isUniqueViolation(e)) throw new Error("Login already exists")
        throw e
    }

    return await getUsers()
}

const deleteUser = async (id) => {
    // Корзина и её позиции удаляются каскадно (ON DELETE CASCADE)
    await query("DELETE FROM users WHERE id = $1", [id])
    return await getUsers()
}

const profileError = (message, status) => {
    const error = new Error(message)
    error.status = status
    return error
}

// Смена имени в профиле (имя также обновляется в отзывах пользователя)
const updateProfile = async (userId, data = {}) => {
    const name = typeof data.name === "string" ? data.name.trim() : ""

    if (name.length < 2 || name.length > 100 || !/^[a-zA-Zа-яА-ЯёЁ\s-]+$/.test(name)) {
        throw profileError("Укажите имя: от 2 до 100 символов, буквы, пробел или дефис", 400)
    }

    return withTransaction(async (client) => {
        const { rows } = await client.query(
            "UPDATE users SET name = $1, updated_at = now() WHERE id = $2 RETURNING *",
            [name, userId]
        )
        if (!rows[0]) throw profileError("Пользователь не найден", 404)

        await client.query("UPDATE reviews SET author_name = $1 WHERE user_id = $2", [name, userId])

        return mapUser(rows[0])
    })
}

// Смена пароля: проверяем текущий пароль и сохраняем хеш нового
const changePassword = async (userId, data = {}) => {
    const currentPassword = typeof data.current_password === "string" ? data.current_password : ""
    const newPassword = typeof data.new_password === "string" ? data.new_password : ""

    if (!currentPassword) throw profileError("Введите текущий пароль", 400)
    if (!newPassword) throw profileError("Введите новый пароль", 400)
    if (newPassword.length < 6 || newPassword.length > 60) {
        throw profileError("Новый пароль должен быть от 6 до 60 символов", 400)
    }
    if (newPassword === currentPassword) {
        throw profileError("Новый пароль должен отличаться от текущего", 400)
    }

    const { rows } = await query("SELECT password_hash FROM users WHERE id = $1", [userId])
    const user = rows[0]
    if (!user) throw profileError("Пользователь не найден", 404)

    const isPasswordMatch = await bcrypt.compare(currentPassword, user.password_hash)
    if (!isPasswordMatch) throw profileError("Неверный текущий пароль", 400)

    const passwordHash = await bcrypt.hash(newPassword, 10)
    await query("UPDATE users SET password_hash = $1, updated_at = now() WHERE id = $2", [passwordHash, userId])
    // Старые ссылки сброса пароля после смены пароля больше не действуют
    await query("UPDATE password_resets SET used_at = now() WHERE user_id = $1 AND used_at IS NULL", [userId])
}

module.exports = {
    register,
    login,
    getUsers,
    addUsers,
    updateUser,
    deleteUser,
    updateProfile,
    changePassword
}
