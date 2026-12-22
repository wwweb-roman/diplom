const { query } = require("../db")

class ReviewError extends Error {
    constructor(message, status) {
        super(message)
        this.status = status
    }
}

const mapReview = (row) => ({
    _id: row.id,
    product_id: row.product_id,
    product_title: row.product_title ?? null,
    user: row.user_id,
    author_name: row.author_name,
    rating: row.rating,
    text: row.text,
    createdAt: row.created_at,
    updatedAt: row.updated_at
})

const validateReviewInput = (data = {}) => {
    const rating = Number(data.rating)
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
        throw new ReviewError("Оценка должна быть от 1 до 5", 400)
    }

    const text = typeof data.text === "string" ? data.text.trim() : ""
    if (text.length > 1000) {
        throw new ReviewError("Отзыв не длиннее 1000 символов", 400)
    }

    return { rating, text }
}

const getReviewsSummary = async (productId) => {
    const { rows } = await query(
        `SELECT COUNT(*)::int AS count,
                COALESCE(ROUND(AVG(rating)::numeric, 1), 0)::float AS average
         FROM reviews
         WHERE product_id = $1`,
        [productId]
    )
    return { average: rows[0].average, count: rows[0].count }
}

// Отзывы товара + средний рейтинг и количество
const getReviewBundle = async (productId) => {
    const reviewsRes = await query(
        "SELECT * FROM reviews WHERE product_id = $1 ORDER BY created_at DESC, id DESC",
        [productId]
    )
    const summary = await getReviewsSummary(productId)
    return { reviews: reviewsRes.rows.map(mapReview), ...summary }
}

const ensureProductExists = async (productId) => {
    if (!Number.isInteger(productId)) {
        throw new ReviewError("Товар не найден", 404)
    }
    const { rows } = await query("SELECT id FROM products WHERE id = $1", [productId])
    if (!rows[0]) throw new ReviewError("Товар не найден", 404)
}

const createReview = async (user, productId, data) => {
    const { rating, text } = validateReviewInput(data)
    await ensureProductExists(productId)

    // Оставить отзыв можно только после покупки товара (заказ не отменён)
    const purchased = await query(
        `SELECT 1
         FROM orders o
         JOIN order_items oi ON oi.order_id = o.id
         WHERE o.user_id = $1 AND oi.product_id = $2 AND o.status <> 'cancelled'
         LIMIT 1`,
        [user._id, productId]
    )
    if (purchased.rows.length === 0) {
        throw new ReviewError("Отзыв можно оставить только после покупки товара", 403)
    }

    const existing = await query(
        "SELECT id FROM reviews WHERE product_id = $1 AND user_id = $2",
        [productId, user._id]
    )
    if (existing.rows[0]) {
        throw new ReviewError("Вы уже оставляли отзыв об этом товаре", 409)
    }

    await query(
        "INSERT INTO reviews (product_id, user_id, author_name, rating, text) VALUES ($1, $2, $3, $4, $5)",
        [productId, user._id, user.name, rating, text]
    )

    return await getReviewBundle(productId)
}

const updateReview = async (user, productId, data) => {
    const { rating, text } = validateReviewInput(data)
    if (!Number.isInteger(productId)) {
        throw new ReviewError("Товар не найден", 404)
    }

    const existing = await query(
        "SELECT id FROM reviews WHERE product_id = $1 AND user_id = $2",
        [productId, user._id]
    )
    if (!existing.rows[0]) {
        throw new ReviewError("Отзыв не найден", 404)
    }

    await query(
        "UPDATE reviews SET rating = $1, text = $2, author_name = $3, updated_at = now() WHERE id = $4",
        [rating, text, user.name, existing.rows[0].id]
    )

    return await getReviewBundle(productId)
}

// Удалить отзыв может автор или администратор
const deleteReview = async (user, productId, reviewId) => {
    if (!Number.isInteger(reviewId)) {
        throw new ReviewError("Отзыв не найден", 404)
    }
    const { rows } = await query(
        "SELECT * FROM reviews WHERE id = $1 AND product_id = $2",
        [reviewId, productId]
    )
    const review = rows[0]
    if (!review) throw new ReviewError("Отзыв не найден", 404)

    if (review.user_id !== user._id && Number(user.role) !== 0) {
        throw new ReviewError("Нет прав на удаление отзыва", 403)
    }

    await query("DELETE FROM reviews WHERE id = $1", [reviewId])
    return await getReviewBundle(productId)
}

// Все отзывы для админки (новые сверху) с названием товара
const getAllReviews = async () => {
    const { rows } = await query(
        `SELECT r.*, p.title AS product_title
         FROM reviews r
         LEFT JOIN products p ON p.id = r.product_id
         ORDER BY r.created_at DESC, r.id DESC`
    )
    return rows.map(mapReview)
}

const deleteReviewByAdmin = async (reviewId) => {
    const id = Number(reviewId)
    if (Number.isInteger(id)) {
        await query("DELETE FROM reviews WHERE id = $1", [id])
    }
    return await getAllReviews()
}

module.exports = {
    getReviewBundle,
    createReview,
    updateReview,
    deleteReview,
    getAllReviews,
    deleteReviewByAdmin,
    ReviewError
}
