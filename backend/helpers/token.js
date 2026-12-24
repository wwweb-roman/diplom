const jwt = require("jsonwebtoken")

const MIN_SECRET_LENGTH = 32

const getSecret = () => {
    const secret = process.env.JWT_SECRET
    if (
        typeof secret !== "string"
        || secret.length < MIN_SECRET_LENGTH
        || secret.startsWith("change-me")
    ) {
        throw new Error("JWT_SECRET is not configured")
    }
    return secret
}

const getExpiresIn = () => process.env.JWT_EXPIRES_IN || "7d"

module.exports = {
    assertConfigured() {
        getSecret()
    },
    generate(data) {
        return jwt.sign(data, getSecret(), { expiresIn: getExpiresIn() })
    },
    verify(token) {
        return jwt.verify(token, getSecret())
    }
}
