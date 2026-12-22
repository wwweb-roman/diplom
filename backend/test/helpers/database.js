const fs = require("fs")
const path = require("path")
const { Client } = require("pg")
const { testDatabaseUrl } = require("./env")
const { pool } = require("../../db")
const { seed } = require("../../db/seed")

const parseDatabaseName = (urlString) => {
    const url = new URL(urlString)
    return decodeURIComponent(url.pathname.replace(/^\//, ""))
}

// Создаёт тестовую БД, если её ещё нет (при локальном запуске)
const ensureDatabaseExists = async () => {
    const dbName = parseDatabaseName(testDatabaseUrl)

    const adminUrl = new URL(testDatabaseUrl)
    adminUrl.pathname = "/postgres"

    const client = new Client({ connectionString: adminUrl.toString() })
    await client.connect()
    try {
        const { rowCount } = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [dbName])
        if (rowCount === 0) {
            await client.query(`CREATE DATABASE "${dbName.replace(/"/g, '""')}"`)
        }
    } finally {
        await client.end()
    }
}

const initSchema = async () => {
    const schema = fs.readFileSync(path.join(__dirname, "..", "..", "db", "schema.sql"), "utf8")
    await pool.query(schema)
}

// Возвращает тестовую БД к демо-данным из seed-data.json
const resetDatabase = async () => {
    await seed({ silent: true })
}

const prepareTestDatabase = async () => {
    await ensureDatabaseExists()
    await initSchema()
    await resetDatabase()
}

module.exports = { prepareTestDatabase, resetDatabase }
