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

// Подменяем DATABASE_URL до первого require("../../db"): пул создаётся при загрузке модуля
process.env.DATABASE_URL = testDatabaseUrl

// Загруженные в тестах фото пишем во временную папку, а не в рабочий backend/uploads
process.env.UPLOADS_DIR = path.join(os.tmpdir(), "diplom-test-uploads")

module.exports = { testDatabaseUrl }
