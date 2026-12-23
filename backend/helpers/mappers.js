// Преобразование строк PostgreSQL в формат ответов API, который ожидает фронтенд

// Хеш пароля наружу не отдаём
const mapUser = (row) => row && ({
    _id: row.id,
    name: row.name,
    login: row.login,
    email: row.email || "",
    role: String(row.role),
    createdAt: row.created_at ?? null
})

// Товар с подтянутой категорией (для витрины, карточки товара и корзины)
const mapProductWithCategory = (row) => ({
    _id: row._id,
    title: row.title,
    price: row.price,
    image_url: row.image_url,
    count: row.count,
    discount: row.discount,
    description: row.description || "",
    specs: Array.isArray(row.specs) ? row.specs : [],
    rating_average: Number(row.rating_average) || 0,
    rating_count: row.rating_count || 0,
    category: row.category_id
        ? { _id: row.category_id, title: row.category_title, name: row.category_name }
        : null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt
})

// Товар для админки: category — просто id категории
const mapProductRow = (row) => ({
    _id: row._id,
    title: row.title,
    price: row.price,
    image_url: row.image_url,
    count: row.count,
    discount: row.discount,
    description: row.description || "",
    specs: Array.isArray(row.specs) ? row.specs : [],
    rating_average: Number(row.rating_average) || 0,
    rating_count: row.rating_count || 0,
    category: row.category_id,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt
})

module.exports = { mapUser, mapProductWithCategory, mapProductRow }
