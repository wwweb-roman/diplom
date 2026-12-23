const { query } = require("../db")
const { mapProductWithCategory, mapProductRow } = require("../helpers/mappers")
const { removeReviewPhotoUrls } = require("../helpers/uploads")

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

const FROM_PRODUCTS = "FROM products p LEFT JOIN categories c ON c.id = p.category_id"

// Характеристика товара, по значениям которой строится фасетный фильтр «Цвет»
const COLOR_SPEC_NAME = "Цвет"

// Допустимые сортировки каталога: популярность (продажи), рейтинг, новинки, цена, скидка
const SORT_OPTIONS = {
    popular: `(SELECT COALESCE(SUM(oi.quantity), 0)::int
               FROM order_items oi
               JOIN orders o ON o.id = oi.order_id
               WHERE oi.product_id = p.id AND o.status <> 'cancelled') DESC, p.id ASC`,
    rating: "rating_average DESC, rating_count DESC, p.id ASC",
    new: "p.created_at DESC, p.id DESC",
    price_asc: "p.price ASC, p.id ASC",
    price_desc: "p.price DESC, p.id ASC",
    discount: "p.discount DESC, p.id ASC"
}

const toBoolean = (value) => value === true || value === "1" || value === "true"

const parsePrice = (value) => {
    if (value === undefined || value === null || value === "") return null
    const number = Number(value)
    if (!Number.isFinite(number)) return null
    return Math.max(0, Math.floor(number))
}

const parseColorList = (value) => {
    const list = Array.isArray(value)
        ? value.map((item) => String(item).trim())
        : typeof value === "string"
            ? value.split(",").map((item) => item.trim())
            : []
    return [...new Set(list.filter(Boolean))].slice(0, 20)
}

// Приводит query-параметры запроса к нормализованным фильтрам
const parseProductFilters = (params = {}) => {
    let priceMin = parsePrice(params.price_min)
    let priceMax = parsePrice(params.price_max)
    if (priceMin !== null && priceMax !== null && priceMin > priceMax) {
        [priceMin, priceMax] = [priceMax, priceMin]
    }

    const ratingNumber = Number(params.rating_min)
    const ratingMin = params.rating_min !== undefined && params.rating_min !== ""
        && Number.isFinite(ratingNumber) && ratingNumber >= 1 && ratingNumber <= 5
        ? ratingNumber
        : null

    // Обратная совместимость: старый параметр price_find=more/cheaper
    let sort = Object.prototype.hasOwnProperty.call(SORT_OPTIONS, params.sort) ? params.sort : null
    if (!sort) sort = params.price_find === "more" ? "price_desc" : params.price_find === "cheaper" ? "price_asc" : "price_asc"

    return {
        query: typeof params.query_text === "string" ? params.query_text.trim() : "",
        category: params.selected_category && params.selected_category !== "all" ? String(params.selected_category) : "",
        colors: parseColorList(params.color),
        priceMin,
        priceMax,
        inStock: toBoolean(params.in_stock),
        discounted: toBoolean(params.discounted),
        ratingMin,
        sort
    }
}

// WHERE-условия по фильтрам; ignore позволяет исключить фильтр самого фасета при подсчёте его счётчиков
const buildFilterClauses = (filters, { ignore = [] } = {}) => {
    const clauses = []
    const params = []
    const add = (value) => {
        params.push(value)
        return `$${params.length}`
    }

    if (filters.query) {
        const q = add(`%${filters.query}%`)
        clauses.push(`(p.title ILIKE ${q} OR p.description ILIKE ${q})`)
    }
    if (filters.category && !ignore.includes("category")) {
        const c = add(filters.category)
        clauses.push(`(c.title = ${c} OR c.name = ${c})`)
    }
    if (filters.colors.length > 0 && !ignore.includes("color")) {
        const nameParam = add(COLOR_SPEC_NAME)
        const colorsParam = add(filters.colors)
        clauses.push(
            `EXISTS (SELECT 1 FROM jsonb_array_elements(p.specs) AS sp ` +
            `WHERE sp->>'name' = ${nameParam} AND sp->>'value' = ANY(${colorsParam}))`
        )
    }
    if (filters.priceMin !== null && !ignore.includes("price")) {
        clauses.push(`p.price >= ${add(filters.priceMin)}`)
    }
    if (filters.priceMax !== null && !ignore.includes("price")) {
        clauses.push(`p.price <= ${add(filters.priceMax)}`)
    }
    if (filters.inStock && !ignore.includes("stock")) {
        clauses.push("p.count > 0")
    }
    if (filters.discounted && !ignore.includes("discount")) {
        clauses.push("p.discount > 0")
    }
    if (filters.ratingMin !== null && !ignore.includes("rating")) {
        const ratingParam = add(filters.ratingMin)
        clauses.push(`COALESCE((SELECT AVG(rv.rating) FROM reviews rv WHERE rv.product_id = p.id), 0) >= ${ratingParam}`)
    }

    return { clauses, params }
}

const whereSql = (clauses) => (clauses.length ? `WHERE ${clauses.join(" AND ")}` : "")

// Бейджи: «Хит продаж» — топ-3 по проданным штукам среди неотменённых заказов,
// «Новинка» — три самых новых товара (по дате создания и id)
const HIT_BADGES_LIMIT = 3
const NEW_BADGES_LIMIT = 3

const getBadgeIds = async () => {
    const [hitsRes, newRes] = await Promise.all([
        query(
            `SELECT oi.product_id AS id
             FROM order_items oi
             JOIN orders o ON o.id = oi.order_id AND o.status <> 'cancelled'
             WHERE oi.product_id IS NOT NULL
             GROUP BY oi.product_id
             HAVING SUM(oi.quantity) > 0
             ORDER BY SUM(oi.quantity) DESC, oi.product_id ASC
             LIMIT $1`,
            [HIT_BADGES_LIMIT]
        ),
        query("SELECT id FROM products ORDER BY created_at DESC, id DESC LIMIT $1", [NEW_BADGES_LIMIT])
    ])

    return {
        hitIds: new Set(hitsRes.rows.map((row) => row.id)),
        newIds: new Set(newRes.rows.map((row) => row.id))
    }
}

const attachBadges = (product, badgeIds) => {
    if (!product) return product
    const badges = []
    if (badgeIds.hitIds.has(product._id)) badges.push("hit")
    if (badgeIds.newIds.has(product._id)) badges.push("new")
    return { ...product, badges }
}

// Возвращает страницу товаров и общее количество товаров под текущие фильтры
const getProducts = async (params = {}) => {
    const limit = Math.min(Math.max(parseInt(params.limit_page, 10) || 5, 1), 100)
    const pageNumber = Math.max(parseInt(params.page, 10) || 1, 1)
    const filters = parseProductFilters(params)
    const { clauses, params: filterParams } = buildFilterClauses(filters)
    const where = whereSql(clauses)

    const limitParam = filterParams.length + 1
    const offsetParam = filterParams.length + 2

    const [countResult, productsRes, badgeIds] = await Promise.all([
        query(`SELECT COUNT(*)::int AS count ${FROM_PRODUCTS} ${where}`, filterParams),
        query(
            `${PRODUCT_WITH_CATEGORY_SELECT}
             ${where}
             ORDER BY ${SORT_OPTIONS[filters.sort]}
             LIMIT $${limitParam} OFFSET $${offsetParam}`,
            [...filterParams, limit, (pageNumber - 1) * limit]
        ),
        getBadgeIds()
    ])

    const total = countResult.rows[0].count
    return {
        items: productsRes.rows.map((row) => attachBadges(mapProductWithCategory(row), badgeIds)),
        total
    }
}

// Фасеты для панели фильтров. Счётчики каждого фасета считаются без учёта его собственного фильтра,
// чтобы пользователь видел, сколько товаров останется при выборе другого значения.
const getProductFacets = async (params = {}) => {
    const filters = parseProductFilters(params)

    const categoryScope = buildFilterClauses(filters, { ignore: ["category"] })
    const colorScope = buildFilterClauses(filters, { ignore: ["color"] })
    const priceScope = buildFilterClauses(filters, { ignore: ["price"] })
    const stockScope = buildFilterClauses(filters, { ignore: ["stock"] })
    const discountScope = buildFilterClauses(filters, { ignore: ["discount"] })
    const ratingScope = buildFilterClauses(filters, { ignore: ["rating"] })

    const [
        categoriesRes,
        colorsRes,
        priceRes,
        stockRes,
        discountRes,
        ratingRes
    ] = await Promise.all([
        query(
            `SELECT c.title, c.name, COUNT(p.id)::int AS count
             ${FROM_PRODUCTS}
             ${whereSql(categoryScope.clauses)}
             GROUP BY c.id, c.title, c.name
             ORDER BY c.id`,
            categoryScope.params
        ),
        query(
            `SELECT sp->>'value' AS value, COUNT(DISTINCT p.id)::int AS count
             ${FROM_PRODUCTS}
             CROSS JOIN LATERAL jsonb_array_elements(p.specs) AS sp
             ${whereSql([...colorScope.clauses, `sp->>'name' = $${colorScope.params.length + 1}`])}
             GROUP BY sp->>'value'
             ORDER BY count DESC, value ASC`,
            [...colorScope.params, COLOR_SPEC_NAME]
        ),
        query(
            `SELECT MIN(p.price)::int AS min, MAX(p.price)::int AS max
             ${FROM_PRODUCTS}
             ${whereSql(priceScope.clauses)}`,
            priceScope.params
        ),
        query(
            `SELECT COUNT(*) FILTER (WHERE p.count > 0)::int AS in_stock,
                    COUNT(*) FILTER (WHERE p.count = 0)::int AS out_of_stock
             ${FROM_PRODUCTS}
             ${whereSql(stockScope.clauses)}`,
            stockScope.params
        ),
        query(
            `SELECT COUNT(*) FILTER (WHERE p.discount > 0)::int AS with_discount,
                    COUNT(*) FILTER (WHERE p.discount = 0)::int AS without_discount
             ${FROM_PRODUCTS}
             ${whereSql(discountScope.clauses)}`,
            discountScope.params
        ),
        query(
            `SELECT COUNT(*) FILTER (WHERE COALESCE((SELECT AVG(rv.rating) FROM reviews rv WHERE rv.product_id = p.id), 0) >= 4)::int AS four_plus,
                    COUNT(*)::int AS total
             ${FROM_PRODUCTS}
             ${whereSql(ratingScope.clauses)}`,
            ratingScope.params
        )
    ])

    return {
        categories: categoriesRes.rows.map((row) => ({ title: row.title, name: row.name, count: row.count })),
        colors: colorsRes.rows.map((row) => ({ value: row.value, count: row.count })),
        price: {
            min: priceRes.rows[0]?.min ?? null,
            max: priceRes.rows[0]?.max ?? null
        },
        stock: stockRes.rows[0],
        discount: discountRes.rows[0],
        rating: ratingRes.rows[0]
    }
}

// Живые подсказки поиска: товары (с миниатюрами) и категории по подстроке названия/описания
const getSearchSuggestions = async (params = {}) => {
    const q = typeof params.q === "string" ? params.q.trim() : ""
    if (q.length < 2) return { query: q, products: [], categories: [] }

    const pattern = `%${q}%`
    const prefix = `${q}%`

    const [productsRes, categoriesRes] = await Promise.all([
        query(
            `SELECT p.id AS _id, p.title, p.price, p.discount, p.image_url,
                    c.title AS category_title, c.name AS category_name
             FROM products p
             LEFT JOIN categories c ON c.id = p.category_id
             WHERE p.title ILIKE $1 OR p.description ILIKE $1
             ORDER BY (p.title ILIKE $2) DESC, p.id ASC
             LIMIT 6`,
            [pattern, prefix]
        ),
        query(
            `SELECT c.id AS _id, c.title, c.name,
                    (SELECT COUNT(*)::int FROM products p WHERE p.category_id = c.id) AS products_count
             FROM categories c
             WHERE c.title ILIKE $1 OR c.name ILIKE $1
             ORDER BY (c.name ILIKE $2 OR c.title ILIKE $2) DESC, c.id ASC
             LIMIT 3`,
            [pattern, prefix]
        )
    ])

    return {
        query: q,
        products: productsRes.rows.map((row) => ({
            _id: row._id,
            title: row.title,
            price: row.price,
            discount: row.discount,
            image_url: row.image_url,
            category: row.category_title
                ? { title: row.category_title, name: row.category_name }
                : null
        })),
        categories: categoriesRes.rows.map((row) => ({
            _id: row._id,
            title: row.title,
            name: row.name,
            products_count: row.products_count
        }))
    }
}

const getProductsNoPopulate = async () => {
    const { rows } = await query(`${PRODUCT_ROW_SELECT} ORDER BY p.id`)
    return rows.map(mapProductRow)
}

const getProduct = async (data) => {
    const id = Number(data.id)
    if (!Number.isInteger(id)) return null

    const [{ rows }, badgeIds] = await Promise.all([
        query(`${PRODUCT_WITH_CATEGORY_SELECT} WHERE p.id = $1`, [id]),
        getBadgeIds()
    ])
    return rows[0] ? attachBadges(mapProductWithCategory(rows[0]), badgeIds) : null
}

const productNotFoundError = () => {
    const error = new Error("Товар не найден")
    error.status = 404
    return error
}

// Похожие товары (сначала та же категория, затем лучшие по рейтингу)
// и «С этим покупают» (частота совместных покупок в неотменённых заказах)
const getRelatedProducts = async (id) => {
    const productId = Number(id)
    if (!Number.isInteger(productId)) throw productNotFoundError()

    const productRes = await query("SELECT id, category_id FROM products WHERE id = $1", [productId])
    const current = productRes.rows[0]
    if (!current) throw productNotFoundError()

    const badgeIds = await getBadgeIds()

    const [similarRes, togetherRes] = await Promise.all([
        query(
            `${PRODUCT_WITH_CATEGORY_SELECT}
             WHERE p.id <> $1
             ORDER BY (p.category_id IS NOT DISTINCT FROM $2) DESC,
                      rating_average DESC, rating_count DESC, p.id ASC
             LIMIT 4`,
            [productId, current.category_id]
        ),
        query(
            `WITH co AS (
                SELECT oi2.product_id, COUNT(DISTINCT oi2.order_id)::int AS together_count
                FROM order_items oi1
                JOIN orders o ON o.id = oi1.order_id AND o.status <> 'cancelled'
                JOIN order_items oi2 ON oi2.order_id = oi1.order_id
                    AND oi2.product_id IS NOT NULL
                    AND oi2.product_id <> oi1.product_id
                WHERE oi1.product_id = $1
                GROUP BY oi2.product_id
             )
             ${PRODUCT_WITH_CATEGORY_SELECT}
             JOIN co ON co.product_id = p.id
             ORDER BY co.together_count DESC, p.id ASC
             LIMIT 4`,
            [productId]
        )
    ])

    return {
        similar: similarRes.rows.map((row) => attachBadges(mapProductWithCategory(row), badgeIds)),
        bought_together: togetherRes.rows.map((row) => attachBadges(mapProductWithCategory(row), badgeIds))
    }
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
    // Фото из отзывов удалим с диска после каскадного удаления самого товара и отзывов
    const reviewsRes = await query("SELECT photos FROM reviews WHERE product_id = $1", [id])
    const reviewPhotos = reviewsRes.rows.flatMap((row) => (Array.isArray(row.photos) ? row.photos : []))

    // Позиции корзин с этим товаром удаляются каскадно (ON DELETE CASCADE)
    await query("DELETE FROM products WHERE id = $1", [id])
    await removeReviewPhotoUrls(reviewPhotos)
    return await getProductsNoPopulate()
}

module.exports = {
    getProducts,
    getProductFacets,
    getSearchSuggestions,
    getProduct,
    getRelatedProducts,
    addProduct,
    updateProduct,
    deleteProduct,
    getProductsNoPopulate,
    SORT_OPTIONS
}
