const { verify } = require("../helpers/token")
const { query } = require("../db")
const { mapUser } = require("../helpers/mappers")

module.exports = async function (req, res, next) {
    const tokenData = verify(req.cookies.token)

    const { rows } = await query("SELECT * FROM users WHERE id = $1", [tokenData.id])
    const user = rows[0]

    if (!user) {
        res.send({ error: "Authenticated user not found", data: null })
        return
    }

    req.user = mapUser(user)

    next()
}
