const { query } = require("../db")

class PromoCodeError extends Error {
    constructor(message, status) {
        super(message)
        this.status = status
    }
}

// Коды храним и сравниваем в верхнем регистре без пробелов по краям
const normalizePromoCode = (value) => (typeof value === "string" ? value.trim().toUpperCase() : "")

const formatAmount = (value) => Number(value).toLocaleString("ru-RU")

const mapPromoCode = (row) => ({
    _id: row.id,
    code: row.code,
    discount_percent: row.discount_percent,
    min_order_total: row.min_order_total,
    max_uses: row.max_uses,
    used_count: row.used_count,
    is_active: row.is_active,
    expires_at: row.expires_at || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at
})

const PROMO_SELECT = `
    SELECT id, code, discount_percent, min_order_total, max_uses, used_count,
           is_active, expires_at::text AS expires_at, created_at, updated_at
    FROM promo_codes
`

const getPromoCodes = async () => {
    const { rows } = await query(`${PROMO_SELECT} ORDER BY id DESC`)
    return rows.map(mapPromoCode)
}

// Публичный список действующих промокодов для страницы «Акции»:
// только активные, не истёкшие и не исчерпавшие лимит использований
const getPublicPromoCodes = async () => {
    const { rows } = await query(
        `SELECT code, discount_percent, min_order_total, max_uses, used_count, expires_at::text AS expires_at
         FROM promo_codes
         WHERE is_active = true
           AND (expires_at IS NULL OR expires_at >= CURRENT_DATE)
           AND (max_uses IS NULL OR used_count < max_uses)
         ORDER BY discount_percent DESC, min_order_total ASC, code ASC`
    )
    return rows.map((row) => ({
        code: row.code,
        discount_percent: row.discount_percent,
        min_order_total: row.min_order_total,
        expires_at: row.expires_at || null,
        remaining_uses: row.max_uses === null ? null : Math.max(0, row.max_uses - row.used_count)
    }))
}

const isValidDate = (value) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
    const [year, month, day] = value.split("-").map(Number)
    const date = new Date(Date.UTC(year, month - 1, day))
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

const validatePromoInput = (data = {}) => {
    const code = normalizePromoCode(data.code)
    if (!/^[A-Z0-9_-]{3,30}$/.test(code)) {
        throw new PromoCodeError("Код: от 3 до 30 символов — латинские буквы, цифры, дефис или подчёркивание", 400)
    }

    const discountPercent = Number(data.discount_percent)
    if (!Number.isInteger(discountPercent) || discountPercent < 1 || discountPercent > 100) {
        throw new PromoCodeError("Скидка должна быть целым числом от 1 до 100", 400)
    }

    const minOrderTotal = data.min_order_total === "" || data.min_order_total === undefined || data.min_order_total === null
        ? 0
        : Number(data.min_order_total)
    if (!Number.isInteger(minOrderTotal) || minOrderTotal < 0) {
        throw new PromoCodeError("Минимальная сумма должна быть целым числом от 0", 400)
    }

    let maxUses = null
    if (data.max_uses !== "" && data.max_uses !== undefined && data.max_uses !== null) {
        maxUses = Number(data.max_uses)
        if (!Number.isInteger(maxUses) || maxUses < 1) {
            throw new PromoCodeError("Лимит использований должен быть целым числом от 1 или пустым", 400)
        }
    }

    let expiresAt = null
    if (data.expires_at) {
        const raw = String(data.expires_at).trim()
        if (!isValidDate(raw)) {
            throw new PromoCodeError("Укажите дату окончания в формате ГГГГ-ММ-ДД", 400)
        }
        expiresAt = raw
    }

    const isActive = data.is_active === undefined ? true : Boolean(data.is_active)

    return { code, discountPercent, minOrderTotal, maxUses, expiresAt, isActive }
}

const assertCodeIsFree = async (code, exceptId = null) => {
    const { rows } = await query(
        "SELECT id FROM promo_codes WHERE code = $1 AND ($2::int IS NULL OR id <> $2::int)",
        [code, exceptId]
    )
    if (rows[0]) throw new PromoCodeError("Промокод с таким кодом уже существует", 409)
}

const addPromoCode = async (data) => {
    const input = validatePromoInput(data)
    await assertCodeIsFree(input.code)

    try {
        await query(
            `INSERT INTO promo_codes (code, discount_percent, min_order_total, max_uses, is_active, expires_at)
             VALUES ($1, $2, $3, $4, $5, $6)`,
            [input.code, input.discountPercent, input.minOrderTotal, input.maxUses, input.isActive, input.expiresAt]
        )
    } catch (e) {
        if (e.code === "23505") throw new PromoCodeError("Промокод с таким кодом уже существует", 409)
        throw e
    }

    return await getPromoCodes()
}

const updatePromoCode = async (data) => {
    const id = Number(data._id)
    if (!Number.isInteger(id)) throw new PromoCodeError("Промокод не найден", 404)

    const existing = await query("SELECT id, used_count FROM promo_codes WHERE id = $1", [id])
    if (!existing.rows[0]) throw new PromoCodeError("Промокод не найден", 404)

    const input = validatePromoInput(data)
    if (input.maxUses !== null && input.maxUses < existing.rows[0].used_count) {
        throw new PromoCodeError(
            `Лимит использований не может быть меньше уже использованного количества (${existing.rows[0].used_count})`,
            400
        )
    }

    await assertCodeIsFree(input.code, id)

    try {
        await query(
            `UPDATE promo_codes
             SET code = $1, discount_percent = $2, min_order_total = $3, max_uses = $4,
                 is_active = $5, expires_at = $6, updated_at = now()
             WHERE id = $7`,
            [input.code, input.discountPercent, input.minOrderTotal, input.maxUses, input.isActive, input.expiresAt, id]
        )
    } catch (e) {
        if (e.code === "23505") throw new PromoCodeError("Промокод с таким кодом уже существует", 409)
        throw e
    }

    return await getPromoCodes()
}

const deletePromoCode = async (id) => {
    const promoId = Number(id)
    if (Number.isInteger(promoId)) {
        await query("DELETE FROM promo_codes WHERE id = $1", [promoId])
    }
    return await getPromoCodes()
}

const PROMO_CHECK_SELECT = `
    SELECT id, code, discount_percent, min_order_total, max_uses, used_count, is_active,
           (expires_at IS NOT NULL AND expires_at < CURRENT_DATE) AS is_expired
    FROM promo_codes
    WHERE code = $1
`

// Проверяет, что промокод можно применить к сумме товаров (без доставки)
const assertPromoUsable = (promo, itemsTotal) => {
    if (!promo) throw new PromoCodeError("Промокод не найден", 404)
    if (!promo.is_active) throw new PromoCodeError("Промокод неактивен", 400)
    if (promo.is_expired) throw new PromoCodeError("Срок действия промокода истёк", 400)
    if (promo.max_uses !== null && promo.used_count >= promo.max_uses) {
        throw new PromoCodeError("Промокод больше не действует: лимит использований исчерпан", 400)
    }
    if (itemsTotal < promo.min_order_total) {
        throw new PromoCodeError(`Промокод действует при сумме товаров от ${formatAmount(promo.min_order_total)} ₽`, 400)
    }
}

const calculatePromoDiscount = (promo, itemsTotal) =>
    Math.floor((itemsTotal * promo.discount_percent) / 100)

// Предварительная проверка промокода на странице оформления заказа
const validatePromoCode = async (data = {}) => {
    const code = normalizePromoCode(data.code)
    if (!code) throw new PromoCodeError("Введите промокод", 400)

    const itemsTotal = Number(data.items_total)
    if (!Number.isInteger(itemsTotal) || itemsTotal < 0) {
        throw new PromoCodeError("Некорректная сумма заказа", 400)
    }

    const { rows } = await query(PROMO_CHECK_SELECT, [code])
    const promo = rows[0]
    assertPromoUsable(promo, itemsTotal)

    const discountAmount = calculatePromoDiscount(promo, itemsTotal)

    return {
        code: promo.code,
        discount_percent: promo.discount_percent,
        min_order_total: promo.min_order_total,
        discount_amount: discountAmount,
        items_total: itemsTotal,
        total: itemsTotal - discountAmount
    }
}

// Блокирует строку промокода на время транзакции заказа, чтобы лимит не превысить
const findPromoForUpdate = async (client, code) => {
    const { rows } = await client.query(`${PROMO_CHECK_SELECT} FOR UPDATE`, [code])
    return rows[0]
}

module.exports = {
    getPromoCodes,
    getPublicPromoCodes,
    addPromoCode,
    updatePromoCode,
    deletePromoCode,
    validatePromoCode,
    normalizePromoCode,
    assertPromoUsable,
    calculatePromoDiscount,
    findPromoForUpdate,
    PromoCodeError
}
