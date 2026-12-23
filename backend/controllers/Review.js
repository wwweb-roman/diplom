const { query } = require("../db")
const { removeReviewPhotoUrls, MAX_REVIEW_PHOTOS, photoUrl } = require("../helpers/uploads")

class ReviewError extends Error {
    constructor(message, status) {
        super(message)
        this.status = status
    }
}

const MAX_PHOTOS_ERROR = "К отзыву можно прикрепить не больше 4 фото"

// Список фото отзыва: только строковые URL, без пустых значений
const normalizePhotos = (value) => {
    if (!Array.isArray(value)) return []
    return value
        .filter((item) => typeof item === "string" && item.trim())
        .map((item) => item.trim())
}

const mapReview = (row) => ({
    _id: row.id,
    product_id: row.product_id,
    product_title: row.product_title ?? null,
    user: row.user_id,
    author_name: row.author_name,
    rating: row.rating,
    text: row.text,
    photos: normalizePhotos(row.photos),
    helpful_count: Number(row.helpful_count) || 0,
    helpful_by_me: Boolean(row.helpful_by_me),
    admin_reply: row.admin_reply || "",
    admin_reply_at: row.admin_reply_at || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at
})

// При редактировании отзыва клиент присылает, какие из сохранённых фото оставить.
// null — поле не передано, значит сохраняем все прежние фото.
const parseKeepPhotos = (value) => {
    if (value === undefined || value === null) return null
    let list = value
    if (typeof value === "string") {
        if (value.trim() === "") return []
        try {
            list = JSON.parse(value)
        } catch {
            throw new ReviewError("Некорректный список фото", 400)
        }
    }
    if (!Array.isArray(list)) {
        throw new ReviewError("Некорректный список фото", 400)
    }
    return [...new Set(list.filter((item) => typeof item === "string"))]
}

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

// Отзывы товара + средний рейтинг и количество. Для авторизованного пользователя — его отметки «Полезно».
const getReviewBundle = async (productId, user = null) => {
    const userId = Number.isInteger(user?._id) ? user._id : null
    const reviewsRes = await query(
        `SELECT r.*,
                (SELECT COUNT(*)::int FROM review_helpful rh WHERE rh.review_id = r.id) AS helpful_count,
                EXISTS (
                    SELECT 1 FROM review_helpful rh
                    WHERE rh.review_id = r.id AND rh.user_id = $2
                ) AS helpful_by_me
         FROM reviews r
         WHERE r.product_id = $1
         ORDER BY r.created_at DESC, r.id DESC`,
        [productId, userId]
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

const createReview = async (user, productId, data, files = []) => {
    const { rating, text } = validateReviewInput(data)
    const uploadedPhotos = Array.isArray(files) ? files : []
    if (uploadedPhotos.length > MAX_REVIEW_PHOTOS) {
        throw new ReviewError(MAX_PHOTOS_ERROR, 400)
    }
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

    const photos = uploadedPhotos.map(photoUrl)

    await query(
        "INSERT INTO reviews (product_id, user_id, author_name, rating, text, photos) VALUES ($1, $2, $3, $4, $5, $6)",
        [productId, user._id, user.name, rating, text, JSON.stringify(photos)]
    )

    return await getReviewBundle(productId, user)
}

const updateReview = async (user, productId, data, files = []) => {
    const { rating, text } = validateReviewInput(data)
    if (!Number.isInteger(productId)) {
        throw new ReviewError("Товар не найден", 404)
    }

    const existing = await query(
        "SELECT id, photos FROM reviews WHERE product_id = $1 AND user_id = $2",
        [productId, user._id]
    )
    if (!existing.rows[0]) {
        throw new ReviewError("Отзыв не найден", 404)
    }

    const previousPhotos = normalizePhotos(existing.rows[0].photos)
    const keepPhotos = parseKeepPhotos(data.keep_photos)
    const keptPhotos = keepPhotos === null
        ? previousPhotos
        : previousPhotos.filter((photo) => keepPhotos.includes(photo))
    const removedPhotos = previousPhotos.filter((photo) => !keptPhotos.includes(photo))
    const uploadedPhotos = Array.isArray(files) ? files : []
    const photos = [...keptPhotos, ...uploadedPhotos.map(photoUrl)]

    if (photos.length > MAX_REVIEW_PHOTOS) {
        throw new ReviewError(MAX_PHOTOS_ERROR, 400)
    }

    await query(
        "UPDATE reviews SET rating = $1, text = $2, author_name = $3, photos = $4, updated_at = now() WHERE id = $5",
        [rating, text, user.name, JSON.stringify(photos), existing.rows[0].id]
    )

    await removeReviewPhotoUrls(removedPhotos)
    return await getReviewBundle(productId, user)
}

// Удалить отзыв может автор или администратор
const deleteReview = async (user, productId, reviewId) => {
    if (!Number.isInteger(reviewId)) {
        throw new ReviewError("Отзыв не найден", 404)
    }
    const { rows } = await query(
        "SELECT id, user_id, photos FROM reviews WHERE id = $1 AND product_id = $2",
        [reviewId, productId]
    )
    const review = rows[0]
    if (!review) throw new ReviewError("Отзыв не найден", 404)

    if (review.user_id !== user._id && Number(user.role) !== 0) {
        throw new ReviewError("Нет прав на удаление отзыва", 403)
    }

    await query("DELETE FROM reviews WHERE id = $1", [reviewId])
    await removeReviewPhotoUrls(normalizePhotos(review.photos))
    return await getReviewBundle(productId, user)
}

// Отметка «Полезный отзыв»: повторный клик снимает отметку. Свой отзыв отмечать нельзя.
const toggleReviewHelpful = async (user, productId, reviewId) => {
    if (!Number.isInteger(reviewId)) throw new ReviewError("Отзыв не найден", 404)
    const reviewRes = await query(
        "SELECT id, user_id FROM reviews WHERE id = $1 AND product_id = $2",
        [reviewId, productId]
    )
    const review = reviewRes.rows[0]
    if (!review) throw new ReviewError("Отзыв не найден", 404)
    if (review.user_id === user._id) {
        throw new ReviewError("Нельзя отметить свой отзыв полезным", 400)
    }

    const existing = await query(
        "SELECT 1 FROM review_helpful WHERE review_id = $1 AND user_id = $2",
        [reviewId, user._id]
    )
    if (existing.rows[0]) {
        await query("DELETE FROM review_helpful WHERE review_id = $1 AND user_id = $2", [reviewId, user._id])
    } else {
        await query(
            "INSERT INTO review_helpful (review_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
            [reviewId, user._id]
        )
    }

    return await getReviewBundle(productId, user)
}

// Ответ магазина на отзыв (админ). Пустая строка убирает ответ.
const replyToReview = async (data = {}) => {
    const id = Number(data._id)
    if (!Number.isInteger(id)) throw new ReviewError("Отзыв не найден", 404)

    const existing = await query("SELECT id FROM reviews WHERE id = $1", [id])
    if (!existing.rows[0]) throw new ReviewError("Отзыв не найден", 404)

    const reply = typeof data.admin_reply === "string" ? data.admin_reply.trim() : ""
    if (reply.length > 1000) throw new ReviewError("Ответ не длиннее 1000 символов", 400)

    await query(
        `UPDATE reviews
         SET admin_reply = $1, admin_reply_at = CASE WHEN $1 = '' THEN NULL ELSE now() END
         WHERE id = $2`,
        [reply, id]
    )

    return await getAllReviews()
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
        const { rows } = await query("SELECT photos FROM reviews WHERE id = $1", [id])
        await query("DELETE FROM reviews WHERE id = $1", [id])
        if (rows[0]) await removeReviewPhotoUrls(normalizePhotos(rows[0].photos))
    }
    return await getAllReviews()
}

module.exports = {
    getReviewBundle,
    createReview,
    updateReview,
    deleteReview,
    toggleReviewHelpful,
    replyToReview,
    getAllReviews,
    deleteReviewByAdmin,
    ReviewError
}
