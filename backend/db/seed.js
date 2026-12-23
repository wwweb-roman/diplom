const fs = require("fs")
const path = require("path")
const bcrypt = require("bcrypt")
const { pool, withTransaction } = require("./index")
const { DEFAULT_ORDER_EMAIL_TEMPLATES } = require("../helpers/order-emails")

const seedData = JSON.parse(fs.readFileSync(path.join(__dirname, "seed-data.json"), "utf8"))

const seed = async ({ silent = false } = {}) => {
    await withTransaction(async (client) => {
        await client.query(
            "TRUNCATE password_resets, order_status_history, payments, promo_codes, favorites, review_helpful, reviews, order_items, orders, basket_items, baskets, products, categories, users, email_log, email_templates, collections RESTART IDENTITY CASCADE"
        )

        const categoryIds = new Map()
        for (const category of seedData.categories) {
            const { rows } = await client.query(
                "INSERT INTO categories (title, name) VALUES ($1, $2) RETURNING id",
                [category.title, category.name]
            )
            categoryIds.set(category.title, rows[0].id)
        }

        const productIds = new Map()
        for (const product of seedData.products) {
            const categoryId = categoryIds.get(product.category)
            if (!categoryId) {
                throw new Error(`Unknown category "${product.category}" for product "${product.title}"`)
            }
            const { rows } = await client.query(
                `INSERT INTO products (title, price, image_url, count, category_id, discount, description, specs)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
                 RETURNING id`,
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
            productIds.set(product.title, rows[0].id)
        }

        const usersByLogin = new Map()
        for (const user of seedData.users) {
            const passwordHash = await bcrypt.hash(user.password, 10)
            const { rows } = await client.query(
                "INSERT INTO users (name, login, email, password_hash, role) VALUES ($1, $2, $3, $4, $5) RETURNING id",
                [user.name, user.login, user.email ?? null, passwordHash, user.role ?? 2]
            )
            await client.query("INSERT INTO baskets (user_id) VALUES ($1)", [rows[0].id])
            usersByLogin.set(user.login, { id: rows[0].id, name: user.name })
        }

        for (const review of seedData.reviews ?? []) {
            const productId = productIds.get(review.product)
            const user = usersByLogin.get(review.user)
            if (!productId || !user) {
                throw new Error(`Cannot seed review: unknown product "${review.product}" or user "${review.user}"`)
            }
            await client.query(
                `INSERT INTO reviews (product_id, user_id, author_name, rating, text, photos, admin_reply, admin_reply_at)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
                 ON CONFLICT (product_id, user_id) DO NOTHING`,
                [
                    productId,
                    user.id,
                    user.name,
                    review.rating,
                    review.text ?? "",
                    JSON.stringify(review.photos ?? []),
                    review.admin_reply ?? "",
                    review.admin_reply ? (review.admin_reply_at ?? new Date()) : null
                ]
            )
        }

        for (const favorite of seedData.favorites ?? []) {
            const productId = productIds.get(favorite.product)
            const user = usersByLogin.get(favorite.user)
            if (!productId || !user) {
                throw new Error(`Cannot seed favorite: unknown product "${favorite.product}" or user "${favorite.user}"`)
            }
            await client.query(
                "INSERT INTO favorites (user_id, product_id) VALUES ($1, $2) ON CONFLICT (user_id, product_id) DO NOTHING",
                [user.id, productId]
            )
        }

        for (const collection of seedData.collections ?? []) {
            await client.query(
                `INSERT INTO collections (title, subtitle, badge_text, rule, filter_value, is_active, sort_order)
                 VALUES ($1, $2, $3, $4, $5, $6, $7)`,
                [
                    collection.title,
                    collection.subtitle ?? "",
                    collection.badge_text ?? "",
                    collection.rule,
                    collection.filter_value ?? null,
                    collection.is_active ?? true,
                    collection.sort_order ?? 0
                ]
            )
        }

        for (const template of DEFAULT_ORDER_EMAIL_TEMPLATES) {
            await client.query(
                `INSERT INTO email_templates (key, name, subject, body, sort_order)
                 VALUES ($1, $2, $3, $4, $5)`,
                [template.key, template.name, template.subject, template.body, template.sort_order]
            )
        }

        for (const promo of seedData.promoCodes ?? []) {
            await client.query(
                `INSERT INTO promo_codes (code, discount_percent, min_order_total, max_uses, is_active, expires_at)
                 VALUES ($1, $2, $3, $4, $5, $6)`,
                [
                    promo.code,
                    promo.discount_percent,
                    promo.min_order_total ?? 0,
                    promo.max_uses ?? null,
                    promo.is_active ?? true,
                    promo.expires_at ?? null
                ]
            )
        }
    })

    if (!silent) {
        const logins = seedData.users.map((user) => `${user.login} / ${user.password}`).join(", ")
        console.log(
            `Seeded: ${seedData.categories.length} categories, ${seedData.products.length} products, ` +
            `${seedData.users.length} users (${logins}), ${(seedData.reviews ?? []).length} reviews, ` +
            `${(seedData.favorites ?? []).length} favorites, ${(seedData.promoCodes ?? []).length} promo codes`
        )
    }
}

if (require.main === module) {
    seed()
        .catch((e) => {
            console.error("Failed to seed database:", e)
            process.exitCode = 1
        })
        .finally(() => pool.end())
}

module.exports = { seed }
