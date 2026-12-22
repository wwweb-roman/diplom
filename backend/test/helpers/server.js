require("./env")
const { prepareTestDatabase, resetDatabase } = require("./database")
const { pool } = require("../../db")
const { start } = require("../../server")

// Поднимает приложение на случайном свободном порту и готовит тестовую БД
const startTestServer = async () => {
    await prepareTestDatabase()
    const httpServer = await start(0)

    return {
        baseUrl: `http://127.0.0.1:${httpServer.address().port}`,
        resetDatabase,
        close: async () => {
            await new Promise((resolve) => {
                httpServer.close(resolve)
                httpServer.closeAllConnections?.()
            })
            await pool.end()
        }
    }
}

module.exports = { startTestServer }
