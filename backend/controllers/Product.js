const { query } = require("../db")
const { mapProductWithCategory, mapProductRow } = require("../helpers/mappers")

const RATING_COLUMNS = `
    COALESCE((SELECT ROUND(AVG(r.rating)::numeric, 1) FROM reviews r WHERE r.product_id = p.id), 0)::float AS rating_average,
    (SELECT COUNT(*)::int FROM reviews r WHERE r.product_id = p.id) AS rating_count
`

const PRODUCT_WITH_CATEGORY_SELECT = `
    SELECT p.id AS _id, p.title, p.price, p.image_url, p.count, p.discount,
           p.description, p.specs,
           ${RATING_COLUMNS},
           p.created_at AS "createdAt", p.updated_at AS "updatedAt",
           c.id AS category_id, c.title AS category_title, c.name AS category_name
    FROM products p
    LEFT JOIN categories c ON c.id = p.category_id
`

const PRODUCT_ROW_SELECT = `
    SELECT p.id AS _id, p.title, p.price, p.image_url, p.count, p.discount,
           p.description, p.specs,
           ${RATING_COLUMNS},
           p.category_id, p.created_at AS "createdAt", p.updated_at AS "updatedAt"
    FROM products p
`

// Возвращает страницу товаров и общее количество товаров под текущий фильтр
const getProducts = async (limit_page = 5, query_text = "", page = 1, price_find, selected_category = "all") => {
    const limit = Math.min(Math.max(parseInt(limit_page, 10) || 5, 1), 100)
    const pageNumber = Math.max(parseInt(page, 10) || 1, 1)

    const conditions = ["(p.title ILIKE $1 OR p.description ILIKE $1)"]
    const filterParams = [`%${query_text || ""}%`]

    if (selected_category && selected_category !== "all") {
        filterParams.push(selected_category)
        conditions.push(`(c.title = $${filterParams.length} OR c.name = $${filterParams.length})`)
    }

    const where = conditions.join(" AND ")

    const countResult = await query(
        `SELECT COUNT(*)::int AS count
         FROM products p
         LEFT JOIN categories c ON c.id = p.category_id
         WHERE ${where}`,
        filterParams
    )
    const total = countResult.rows[0].count

    const order = price_find === "more" ? "DESC" : "ASC"
    const params = [...filterParams, limit, (pageNumber - 1) * limit]
    const { rows } = await query(
        `${PRODUCT_WITH_CATEGORY_SELECT}
         WHERE ${where}
         ORDER BY p.price ${order}, p.id ASC
         LIMIT $${filterParams.length + 1} OFFSET $${filterParams.length + 2}`,
        params
    )

    return { items: rows.map(mapProductWithCategory), total }
}

const getProductsNoPopulate = async () => {
    const { rows } = await query(`${PRODUCT_ROW_SELECT} ORDER BY p.id`)
    return rows.map(mapProductRow)
}

const getProduct = async (data) => {
    const id = Number(data.id)
    if (!Number.isInteger(id)) return null

    const { rows } = await query(`${PRODUCT_WITH_CATEGORY_SELECT} WHERE p.id = $1`, [id])
    return rows[0] ? mapProductWithCategory(rows[0]) : null
}

const normalizeSpecs = (specs) => {
    if (!Array.isArray(specs)) return []
    return specs
        .filter((spec) => spec && typeof spec.name === "string" && typeof spec.value === "string")
        .map((spec) => ({ name: spec.name.trim(), value: spec.value.trim() }))
        .filter((spec) => spec.name && spec.value)
        .slice(0, 30)
}

const normalizeProductInput = (data) => ({
    title: data.title,
    price: data.price,
    image_url: data.image_url,
    count: data.count ?? 0,
    category: data.category === "" || data.category === undefined ? null : data.category,
    discount: data.discount ?? 0,
    description: typeof data.description === "string" ? data.description.trim().slice(0, 5000) : "",
    specs: normalizeSpecs(data.specs)
})

const addProduct = async (data) => {
    const { title, price, image_url, count, category, discount, description, specs } = normalizeProductInput(data)
    await query(
        `INSERT INTO products (title, price, image_url, count, category_id, discount, description, specs)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [title, price, image_url, count, category, discount, description, JSON.stringify(specs)]
    )
    return await getProductsNoPopulate()
}

const updateProduct = async (data) => {
    const { title, price, image_url, count, category, discount, description, specs } = normalizeProductInput(data)
    await query(
        `UPDATE products
         SET title = $1, price = $2, image_url = $3, count = $4,
             category_id = $5, discount = $6, description = $7, specs = $8,
             updated_at = now()
         WHERE id = $9`,
        [title, price, image_url, count, category, discount, description, JSON.stringify(specs), data._id]
    )
    return await getProductsNoPopulate()
}

const deleteProduct = async (id) => {
    // Позиции корзин с этим товаром удаляются каскадно (ON DELETE CASCADE)
    await query("DELETE FROM products WHERE id = $1", [id])
    return await getProductsNoPopulate()
}

module.exports = {
    getProducts,
    getProduct,
    addProduct,
    updateProduct,
    deleteProduct,
    getProductsNoPopulate
}
