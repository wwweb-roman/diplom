const { query } = require("../db")

const getBasketById = async (basketId) => {
    const basketRes = await query("SELECT id, user_id FROM baskets WHERE id = $1", [basketId])
    const basket = basketRes.rows[0]
    if (!basket) return null

    const { rows } = await query(
        `SELECT bi.id AS item_id, bi.selected_count,
                p.id AS _id, p.title, p.price, p.image_url, p.count, p.discount,
                p.created_at AS "createdAt", p.updated_at AS "updatedAt",
                c.id AS category_id, c.title AS category_title, c.name AS category_name
         FROM basket_items bi
         JOIN products p ON p.id = bi.product_id
         LEFT JOIN categories c ON c.id = p.category_id
         WHERE bi.basket_id = $1
         ORDER BY bi.id`,
        [basket.id]
    )

    return {
        _id: basket.id,
        user: basket.user_id,
        products: rows.map((row) => ({
            _id: row.item_id,
            selected_count: row.selected_count,
            product: {
                _id: row._id,
                title: row.title,
                price: row.price,
                image_url: row.image_url,
                count: row.count,
                discount: row.discount,
                category: row.category_id
                    ? { _id: row.category_id, title: row.category_title, name: row.category_name }
                    : null,
                createdAt: row.createdAt,
                updatedAt: row.updatedAt
            }
        }))
    }
}

// Возвращает id корзины пользователя, создавая её при необходимости
const ensureBasket = async (userId) => {
    const { rows } = await query(
        `INSERT INTO baskets (user_id) VALUES ($1)
         ON CONFLICT (user_id) DO UPDATE SET user_id = EXCLUDED.user_id
         RETURNING id`,
        [userId]
    )
    return rows[0].id
}

const getBasket = async (data) => {
    const basketId = await ensureBasket(data.userId)
    return await getBasketById(basketId)
}

const addProductOnBasket = async (data) => {
    const { userId, productAndSelectedCount } = data
    const productId = productAndSelectedCount?.product
    const selectedCount = Number(productAndSelectedCount?.selected_count) || 1

    const basketId = await ensureBasket(userId)

    try {
        await query(
            `INSERT INTO basket_items (basket_id, product_id, selected_count)
             VALUES ($1, $2, $3)
             ON CONFLICT (basket_id, product_id)
             DO UPDATE SET selected_count = basket_items.selected_count + EXCLUDED.selected_count`,
            [basketId, productId, selectedCount]
        )
    } catch (e) {
        if (e.code === "23503") throw new Error("Product not found")
        if (e.code === "23514") throw new Error("Selected count must be at least 1")
        throw e
    }

    return await getBasketById(basketId)
}

const deleteProductOnBasket = async (data) => {
    const { userId, productId } = data

    await query(
        `DELETE FROM basket_items bi
         USING baskets b
         WHERE bi.basket_id = b.id AND b.user_id = $1 AND bi.product_id = $2`,
        [userId, productId]
    )

    return await getBasket({ userId })
}

const putProductOnBasketSelectedCount = async (data) => {
    const { userId, productId, selected_count } = data

    try {
        await query(
            `UPDATE basket_items bi
             SET selected_count = $3
             FROM baskets b
             WHERE bi.basket_id = b.id AND b.user_id = $1 AND bi.product_id = $2`,
            [userId, productId, Number(selected_count)]
        )
    } catch (e) {
        if (e.code === "23514") throw new Error("Selected count must be at least 1")
        throw e
    }

    return await getBasket({ userId })
}

module.exports = {
    getBasket,
    addProductOnBasket,
    deleteProductOnBasket,
    putProductOnBasketSelectedCount
}
