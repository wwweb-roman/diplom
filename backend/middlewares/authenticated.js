const { verify } = require("../helpers/token")
const { query } = require("../db")
const { mapUser } = require("../helpers/mappers")
const { clearAuthCookie } = require("../helpers/cookies")

const unauthorized = (res, error = "Unauthorized") => {
    clearAuthCookie(res)
    res.status(401).send({ error, data: null })
}

module.exports = async function (req, res, next) {
    let tokenData
    try {
        tokenData = verify(req.cookies.token)
    } catch {
        unauthorized(res)
        return
    }

    const id = Number(tokenData?.id)
    if (!Number.isInteger(id)) {
        unauthorized(res)
        return
    }

    try {
        const { rows } = await query("SELECT * FROM users WHERE id = $1", [id])
        const user = rows[0]

        if (!user) {
            unauthorized(res, "Authenticated user not found")
            return
        }

        req.user = mapUser(user)
        next()
    } catch {
        res.status(500).send({ error: "Internal server error", data: null })
    }
}
