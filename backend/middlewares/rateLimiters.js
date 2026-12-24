const { rateLimit } = require("express-rate-limit")

// В автотестах лимиты отключены, чтобы тесты не упирались в 429
const isDisabled = () => process.env.NODE_ENV === "test" || process.env.RATE_LIMIT_DISABLED === "1"

// Фабрика лимитера с единым JSON-ответом в формате API
const createRateLimiter = ({
    windowMs,
    limit,
    message,
    skipSuccessfulRequests = false,
    skip = isDisabled
}) => rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skipSuccessfulRequests,
    skip,
    handler: (req, res) => {
        res.status(429).send({ error: message, data: null })
    }
})

// Вход: считаем только неудачные попытки — успешные входы не расходуют лимит
const authLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    message: "Слишком много попыток входа. Попробуйте через 15 минут",
    skipSuccessfulRequests: true
})

// Регистрация: не больше 5 новых аккаунтов с одного IP за час
const registerLimiter = createRateLimiter({
    windowMs: 60 * 60 * 1000,
    limit: 5,
    message: "Слишком много регистраций. Попробуйте позже"
})

// Запрос сброса пароля: защита от спама письмами
const passwordResetLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    message: "Слишком много запросов на сброс пароля. Попробуйте через 15 минут"
})

// Проверка промокодов: ограничиваем перебор кодов
const promoValidateLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    message: "Слишком много попыток проверить промокод. Попробуйте позже"
})

module.exports = {
    createRateLimiter,
    authLimiter,
    registerLimiter,
    passwordResetLimiter,
    promoValidateLimiter
}
