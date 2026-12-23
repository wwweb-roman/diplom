const { verify } = require("../helpers/token")
const { query } = require("../db")
const { mapUser } = require("../helpers/mappers")

// Мягкая авторизация для публичных маршрутов: если cookie валидна — добавляет req.user, иначе пропускает как гостя
module.exports = async function (req, res, next) {
    try {
        const tokenData = verify(req.cookies?.token)
        const id = Number(tokenData?.id)
        if (Number.isInteger(id)) {
            const { rows } = await query("SELECT * FROM users WHERE id = $1", [id])
            if (rows[0]) req.user = mapUser(rows[0])
        }
    } catch {
        // гость или устаревший токен — для публичного чтения это не ошибка
    }
    next()
}
