const bcrypt = require("bcrypt")
const { query, withTransaction } = require("../db")
const { mapUser } = require("../helpers/mappers")
const { generate } = require("../helpers/token")

const isUniqueViolation = (e) => e.code === "23505"

const register = async (req) => {
    const { name, login, password } = req.body

    if (!password) throw new Error("Password is empty")

    const passwordHash = await bcrypt.hash(password, 10)

    return withTransaction(async (client) => {
        let user
        try {
            const { rows } = await client.query(
                "INSERT INTO users (name, login, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING *",
                [name, login, passwordHash, 2]
            )
            user = rows[0]
        } catch (e) {
            if (isUniqueViolation(e)) throw new Error("Login already exists")
            throw e
        }

        await client.query("INSERT INTO baskets (user_id) VALUES ($1)", [user.id])

        return { user: mapUser(user), token: generate({ id: user.id }) }
    })
}

const INVALID_CREDENTIALS = "Invalid login or password"

const login = async (req) => {
    const { login, password } = req.body

    if (!login || !password) throw new Error(INVALID_CREDENTIALS)

    const { rows } = await query("SELECT * FROM users WHERE login = $1", [login])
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

const addUsers = async (data) => {
    const { name, login, password, role } = data

    if (!password) throw new Error("Password is empty")

    const passwordHash = await bcrypt.hash(password, 10)

    try {
        await withTransaction(async (client) => {
            const { rows } = await client.query(
                "INSERT INTO users (name, login, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING id",
                [name, login, passwordHash, Number(role)]
            )
            await client.query("INSERT INTO baskets (user_id) VALUES ($1)", [rows[0].id])
        })
    } catch (e) {
        if (isUniqueViolation(e)) throw new Error("Login already exists")
        throw e
    }

    return await getUsers()
}

const updateUser = async (data) => {
    const { _id, name, login, password, role } = data

    // В форме редактирования поле password может содержать уже готовый bcrypt-хеш —
    // такой хеш сохраняем как есть, а новый пароль хешируем.
    let passwordHash = null
    if (password) {
        passwordHash = /^\$2[aby]\$/.test(password) ? password : await bcrypt.hash(password, 10)
    }

    try {
        await query(
            `UPDATE users
             SET name = $1, login = $2, role = $3,
                 password_hash = COALESCE($4, password_hash),
                 updated_at = now()
             WHERE id = $5`,
            [name, login, Number(role), passwordHash, _id]
        )
    } catch (e) {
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

module.exports = {
    register,
    login,
    getUsers,
    addUsers,
    updateUser,
    deleteUser
}
