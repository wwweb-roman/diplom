const fs = require("fs")
const path = require("path")
const { pool } = require("./index")

const init = async () => {
    const schema = fs.readFileSync(path.join(__dirname, "schema.sql"), "utf8")
    await pool.query(schema)
    console.log("Database schema is ready")
}

init()
    .catch((e) => {
        console.error("Failed to init database:", e.message)
        process.exitCode = 1
    })
    .finally(() => pool.end())
