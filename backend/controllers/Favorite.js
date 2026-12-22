const { query } = require("../db")
const { mapProductWithCategory } = require("../helpers/mappers")

class FavoriteError extends Error {
    constructor(message, status) {
        super(message)
        this.status = status
    }
}

const FAVORITE_PRODUCTS_SELECT = `
    SELECT p.id AS _id, p.title, p.price, p.image_url, p.count, p.discount,
           p.description, p.specs,
           COALESCE((SELECT ROUND(AVG(r.rating)::numeric, 1) FROM reviews r WHERE r.product_id = p.id), 0)::float AS rating_average,
           (SELECT COUNT(*)::int FROM reviews r WHERE r.product_id = p.id) AS rating_count,
           p.created_at AS "createdAt", p.updated_at AS "updatedAt",
           c.id AS category_id, c.title AS category_title, c.name AS category_name
    FROM favorites f
    JOIN products p ON p.id = f.product_id
    LEFT JOIN categories c ON c.id = p.category_id
`

// id избранных товаров пользователя (новые сверху)
const getFavoriteIds = async (userId) => {
    const { rows } = await query(
        "SELECT product_id FROM favorites WHERE user_id = $1 ORDER BY created_at DESC, product_id DESC",
        [userId]
    )
    return rows.map((row) => row.product_id)
}

// Избранное пользователя: id и сами товары (с категорией и рейтингом)
const getFavorites = async (userId) => {
    const ids = await getFavoriteIds(userId)
    const { rows } = await query(
        `${FAVORITE_PRODUCTS_SELECT} WHERE f.user_id = $1 ORDER BY f.created_at DESC, p.id DESC`,
        [userId]
    )
    return { ids, products: rows.map(mapProductWithCategory) }
}

const addFavorite = async (userId, productId) => {
    if (!Number.isInteger(productId)) {
        throw new FavoriteError("Товар не найден", 404)
    }
    const product = await query("SELECT id FROM products WHERE id = $1", [productId])
    if (!product.rows[0]) {
        throw new FavoriteError("Товар не найден", 404)
    }

    await query(
        "INSERT INTO favorites (user_id, product_id) VALUES ($1, $2) ON CONFLICT (user_id, product_id) DO NOTHING",
        [userId, productId]
    )
    return { ids: await getFavoriteIds(userId) }
}

const removeFavorite = async (userId, productId) => {
    if (Number.isInteger(productId)) {
        await query("DELETE FROM favorites WHERE user_id = $1 AND product_id = $2", [userId, productId])
    }
    return { ids: await getFavoriteIds(userId) }
}

module.exports = { getFavorites, addFavorite, removeFavorite, FavoriteError }
