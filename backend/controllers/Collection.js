const { query } = require("../db")

const COLLECTION_RULES = ["hit", "new", "discounted", "price_max"]
const PREVIEW_PRODUCTS_LIMIT = 3

class CollectionError extends Error {
    constructor(message, status) {
        super(message)
        this.status = status
    }
}

const mapCollection = (row, extra = {}) => ({
    _id: row.id,
    title: row.title,
    subtitle: row.subtitle,
    badge_text: row.badge_text,
    rule: row.rule,
    filter_value: row.filter_value,
    is_active: row.is_active,
    sort_order: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    ...extra
})

// Условие и сортировка товаров подборки. Для «хитов» — сначала проданные, затем по рейтингу.
const buildRuleQuery = (collection) => {
    switch (collection.rule) {
        case "new":
            return { where: "", params: [], order: "p.created_at DESC, p.id DESC" }
        case "discounted":
            return { where: "WHERE p.discount > 0", params: [], order: "p.discount DESC, p.id ASC" }
        case "price_max":
            return { where: "WHERE p.price <= $1", params: [collection.filter_value], order: "p.price ASC, p.id ASC" }
        case "hit":
        default:
            return {
                where: "",
                params: [],
                order: `(SELECT COALESCE(SUM(oi.quantity), 0)::int
                         FROM order_items oi
                         JOIN orders o ON o.id = oi.order_id AND o.status <> 'cancelled'
                         WHERE oi.product_id = p.id) DESC,
                        (SELECT COALESCE(AVG(r.rating), 0)
                         FROM reviews r
                         WHERE r.product_id = p.id) DESC,
                        p.id ASC`
            }
    }
}

const decorateCollection = async (collection) => {
    const { where, params, order } = buildRuleQuery(collection)
    const [countRes, productsRes] = await Promise.all([
        query(`SELECT COUNT(*)::int AS count FROM products p ${where}`, params),
        query(
            `SELECT p.id AS _id, p.title, p.image_url
             FROM products p
             ${where}
             ORDER BY ${order}
             LIMIT $${params.length + 1}`,
            [...params, PREVIEW_PRODUCTS_LIMIT]
        )
    ])
    return mapCollection(collection, {
        products_count: countRes.rows[0].count,
        preview_products: productsRes.rows
    })
}

const getCollectionsFromDb = async (whereSql = "", params = []) => {
    const { rows } = await query(
        `SELECT * FROM collections ${whereSql} ORDER BY sort_order ASC, id ASC`,
        params
    )
    return await Promise.all(rows.map(decorateCollection))
}

// Активные подборки для главной страницы (с количеством товаров и превью)
const getPublicCollections = async () => getCollectionsFromDb("WHERE is_active = true")

// Все подборки для админки, включая выключенные
const getAllCollections = async () => getCollectionsFromDb()

const normalizeCollectionInput = (data = {}) => {
    const title = typeof data.title === "string" ? data.title.trim() : ""
    if (title.length < 2 || title.length > 100) {
        throw new CollectionError("Название подборки должно быть от 2 до 100 символов", 400)
    }

    const subtitle = typeof data.subtitle === "string" ? data.subtitle.trim() : ""
    if (subtitle.length > 200) throw new CollectionError("Подзаголовок не длиннее 200 символов", 400)

    const badgeText = typeof data.badge_text === "string" ? data.badge_text.trim() : ""
    if (badgeText.length > 40) throw new CollectionError("Текст бейджа не длиннее 40 символов", 400)

    const rule = typeof data.rule === "string" ? data.rule : ""
    if (!COLLECTION_RULES.includes(rule)) {
        throw new CollectionError("Недопустимое правило подборки", 400)
    }

    let filterValue = null
    if (rule === "price_max") {
        const value = Number(data.filter_value)
        if (!Number.isInteger(value) || value < 1 || value > 100000000) {
            throw new CollectionError("Укажите максимальную цену целым числом больше нуля", 400)
        }
        filterValue = value
    }

    const sortOrderNumber = Number(data.sort_order ?? 0)
    if (!Number.isInteger(sortOrderNumber) || sortOrderNumber < 0 || sortOrderNumber > 1000) {
        throw new CollectionError("Порядок сортировки — целое число от 0 до 1000", 400)
    }

    return {
        title,
        subtitle,
        badge_text: badgeText,
        rule,
        filter_value: filterValue,
        is_active: data.is_active === undefined ? true : Boolean(data.is_active),
        sort_order: sortOrderNumber
    }
}

const addCollection = async (data) => {
    const collection = normalizeCollectionInput(data)
    await query(
        `INSERT INTO collections (title, subtitle, badge_text, rule, filter_value, is_active, sort_order)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
            collection.title,
            collection.subtitle,
            collection.badge_text,
            collection.rule,
            collection.filter_value,
            collection.is_active,
            collection.sort_order
        ]
    )
    return await getAllCollections()
}

const updateCollection = async (data) => {
    const id = Number(data._id)
    if (!Number.isInteger(id)) throw new CollectionError("Подборка не найдена", 404)

    const existing = await query("SELECT id FROM collections WHERE id = $1", [id])
    if (!existing.rows[0]) throw new CollectionError("Подборка не найдена", 404)

    const collection = normalizeCollectionInput(data)
    await query(
        `UPDATE collections
         SET title = $1, subtitle = $2, badge_text = $3, rule = $4, filter_value = $5,
             is_active = $6, sort_order = $7, updated_at = now()
         WHERE id = $8`,
        [
            collection.title,
            collection.subtitle,
            collection.badge_text,
            collection.rule,
            collection.filter_value,
            collection.is_active,
            collection.sort_order,
            id
        ]
    )
    return await getAllCollections()
}

const deleteCollection = async (id) => {
    const numericId = Number(id)
    if (Number.isInteger(numericId)) {
        await query("DELETE FROM collections WHERE id = $1", [numericId])
    }
    return await getAllCollections()
}

module.exports = {
    COLLECTION_RULES,
    CollectionError,
    getPublicCollections,
    getAllCollections,
    addCollection,
    updateCollection,
    deleteCollection
}
