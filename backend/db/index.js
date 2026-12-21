require("dotenv").config({ quiet: true })
const { Pool } = require("pg")

const connectionString =
    process.env.DATABASE_URL || "postgres://postgres:postgres@localhost:5432/diplom"

const pool = new Pool({ connectionString })

const query = (text, params) => pool.query(text, params)

const withTransaction = async (fn) => {
    const client = await pool.connect()
    try {
        await client.query("BEGIN")
        const result = await fn(client)
        await client.query("COMMIT")
        return result
    } catch (e) {
        await client.query("ROLLBACK")
        throw e
    } finally {
        client.release()
    }
}

module.exports = { pool, query, withTransaction }
