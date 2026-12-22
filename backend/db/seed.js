const fs = require("fs")
const path = require("path")
const bcrypt = require("bcrypt")
const { pool, withTransaction } = require("./index")

const repoDir = path.join(__dirname, "..", "..")

// Файлы test.*.json — экспорт из MongoDB (Extended JSON: $oid, $date).
// Преобразуем их в обычные значения.
const fromExtendedJson = (value) => {
    if (Array.isArray(value)) return value.map(fromExtendedJson)
    if (value && typeof value === "object") {
        const keys = Object.keys(value)
        if (keys.length === 1 && keys[0] === "$oid") return String(value.$oid)
        if (keys.length === 1 && keys[0] === "$date") return new Date(value.$date)
        return Object.fromEntries(keys.map((key) => [key, fromExtendedJson(value[key])]))
    }
    return value
}

const readTestData = (file) =>
    fromExtendedJson(JSON.parse(fs.readFileSync(path.join(repoDir, file), "utf8")))

const seed = async () => {
    const categories = readTestData("test.categories.json")
    const products = readTestData("test.products.json")
    const users = readTestData("test.users.json")
    const baskets = readTestData("test.baskets.json")

    await withTransaction(async (client) => {
        await client.query(
            "TRUNCATE order_items, orders, basket_items, baskets, products, categories, users RESTART IDENTITY CASCADE"
        )

        const categoryIds = new Map()
        for (const category of categories) {
            const { rows } = await client.query(
                "INSERT INTO categories (title, name) VALUES ($1, $2) RETURNING id",
                [category.title, category.name]
            )
            categoryIds.set(String(category._id), rows[0].id)
        }

        const productIds = new Map()
        for (const product of products) {
            const { rows } = await client.query(
                `INSERT INTO products
                    (title, price, image_url, count, category_id, discount, created_at, updated_at)
                 VALUES ($1, $2, $3, $4, $5, $6, COALESCE($7, now()), COALESCE($8, now()))
                 RETURNING id`,
                [
                    product.title,
                    product.price,
                    product.image_url,
                    product.count,
                    categoryIds.get(String(product.category)) ?? null,
                    product.discount ?? 0,
                    product.createdAt || null,
                    product.updatedAt || null
                ]
            )
            productIds.set(String(product._id), rows[0].id)
        }

        const userIds = new Map()
        for (const user of users) {
            const { rows } = await client.query(
                "INSERT INTO users (name, login, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING id",
                [user.name, user.login, user.password, Number(user.role)]
            )
            userIds.set(String(user._id), rows[0].id)
        }

        // Аккаунт администратора для админ-панели: admin / admin123
        const adminHash = await bcrypt.hash("admin123", 10)
        const { rows: adminRows } = await client.query(
            "INSERT INTO users (name, login, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING id",
            ["Admin", "admin", adminHash, 0]
        )

        for (const basket of baskets) {
            const userId = userIds.get(String(basket.user))
            if (!userId) continue

            const { rows } = await client.query(
                "INSERT INTO baskets (user_id) VALUES ($1) RETURNING id",
                [userId]
            )
            for (const item of basket.products || []) {
                const productId = productIds.get(String(item.product))
                if (!productId) continue
                await client.query(
                    `INSERT INTO basket_items (basket_id, product_id, selected_count)
                     VALUES ($1, $2, $3)
                     ON CONFLICT (basket_id, product_id) DO NOTHING`,
                    [rows[0].id, productId, item.selected_count]
                )
            }
        }

        await client.query("INSERT INTO baskets (user_id) VALUES ($1)", [adminRows[0].id])
    })

    console.log(
        `Seeded: ${categories.length} categories, ${products.length} products, ` +
        `${users.length + 1} users, ${baskets.length + 1} baskets (admin: admin / admin123)`
    )
}

seed()
    .catch((e) => {
        console.error("Failed to seed database:", e)
        process.exitCode = 1
    })
    .finally(() => pool.end())
