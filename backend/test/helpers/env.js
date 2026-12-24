const os = require("os")
const path = require("path")
const dotenv = require("dotenv")

// .env лежит в корне backend — читаем его явно, чтобы тесты не зависели от cwd
dotenv.config({ path: path.join(__dirname, "..", "..", ".env"), quiet: true })

const DEFAULT_DATABASE_URL = "postgres://postgres:123@localhost:5436/diplom"

// Тесты всегда работают с отдельной БД: <имя из DATABASE_URL>_test.
// В CI можно передать готовую строку через TEST_DATABASE_URL.
const buildTestDatabaseUrl = () => {
    if (process.env.TEST_DATABASE_URL) return process.env.TEST_DATABASE_URL

    const baseUrl = process.env.DATABASE_URL || DEFAULT_DATABASE_URL
    const url = new URL(baseUrl)
    const dbName = decodeURIComponent(url.pathname.replace(/^\//, "")) || "diplom"
    url.pathname = `/${dbName}_test`
    return url.toString()
}

const testDatabaseUrl = buildTestDatabaseUrl()

// Тестовый режим: отключает rate limiting и Secure-cookie, задаёт отдельный JWT-секрет.
// CLIENT_URL/ CORS_ORIGINS фиксируем, чтобы локальный LAN-адрес из .env не влиял на тесты.
process.env.NODE_ENV = "test"
process.env.JWT_SECRET = "diplom-test-jwt-secret-not-for-production-use"
process.env.JWT_EXPIRES_IN = "7d"
process.env.CLIENT_URL = "http://localhost:5173"
process.env.CORS_ORIGINS = ""

// Подменяем DATABASE_URL до первого require("../../db"): пул создаётся при загрузке модуля
process.env.DATABASE_URL = testDatabaseUrl

// Тесты не должны отправлять настоящие письма, даже если SMTP настроен в .env.
// Именно пустые строки, а не delete: повторный dotenv.config() в db/index.js не перезапишет
// уже заданные переменные, и SMTP останется выключенным на всё время тестов.
for (const key of ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "MAIL_FROM"]) {
    process.env[key] = ""
}

// Загруженные в тестах фото пишем во временную папку, а не в рабочий backend/uploads
process.env.UPLOADS_DIR = path.join(os.tmpdir(), "diplom-test-uploads")

module.exports = { testDatabaseUrl }
