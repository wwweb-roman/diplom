const fs = require("fs")
const path = require("path")
const bcrypt = require("bcrypt")
const { pool, withTransaction } = require("./index")

const seedData = JSON.parse(fs.readFileSync(path.join(__dirname, "seed-data.json"), "utf8"))

const seed = async () => {
    await withTransaction(async (client) => {
        await client.query(
            "TRUNCATE order_items, orders, basket_items, baskets, products, categories, users RESTART IDENTITY CASCADE"
        )

        const categoryIds = new Map()
        for (const category of seedData.categories) {
            const { rows } = await client.query(
                "INSERT INTO categories (title, name) VALUES ($1, $2) RETURNING id",
                [category.title, category.name]
            )
            categoryIds.set(category.title, rows[0].id)
        }

        for (const product of seedData.products) {
            const categoryId = categoryIds.get(product.category)
            if (!categoryId) {
                throw new Error(`Unknown category "${product.category}" for product "${product.title}"`)
            }
            await client.query(
                `INSERT INTO products (title, price, image_url, count, category_id, discount, description, specs)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
                [
                    product.title,
                    product.price,
                    product.image_url,
                    product.count,
                    categoryId,
                    product.discount ?? 0,
                    product.description ?? "",
                    JSON.stringify(product.specs ?? [])
                ]
            )
        }

        for (const user of seedData.users) {
            const passwordHash = await bcrypt.hash(user.password, 10)
            const { rows } = await client.query(
                "INSERT INTO users (name, login, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING id",
                [user.name, user.login, passwordHash, user.role ?? 2]
            )
            await client.query("INSERT INTO baskets (user_id) VALUES ($1)", [rows[0].id])
        }
    })

    const logins = seedData.users.map((user) => `${user.login} / ${user.password}`).join(", ")
    console.log(
        `Seeded: ${seedData.categories.length} categories, ${seedData.products.length} products, ` +
        `${seedData.users.length} users (${logins})`
    )
}

seed()
    .catch((e) => {
        console.error("Failed to seed database:", e)
        process.exitCode = 1
    })
    .finally(() => pool.end())
