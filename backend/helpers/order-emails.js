const { query } = require("../db")
const mailer = require("./mailer")

const PICKUP_ADDRESS = "г. Москва, ул. Тверская, 1"

const ORDER_STATUS_LABELS = {
    new: "Новый",
    processing: "Передан в доставку",
    done: "Выполнен",
    cancelled: "Отменён"
}

// Какие статусы заказа сопровождаются письмом (шаблоны можно править в админке)
const ORDER_STATUS_EMAIL_KEYS = {
    processing: "order_processing",
    done: "order_done",
    cancelled: "order_cancelled"
}

const DEFAULT_ORDER_EMAIL_TEMPLATES = [
    {
        key: "order_created",
        name: "Заказ оформлен",
        sort_order: 1,
        subject: "Заказ №{{order_id}} оформлен",
        body: [
            "Здравствуйте, {{name}}!",
            "",
            "Спасибо за заказ №{{order_id}} на сумму {{order_total}}.",
            "Состав заказа:",
            "{{order_items}}",
            "",
            "{{delivery}}",
            "",
            "Мы сообщим вам, когда заказ будет передан в доставку."
        ].join("\n")
    },
    {
        key: "order_processing",
        name: "Заказ передан в доставку",
        sort_order: 2,
        subject: "Заказ №{{order_id}} передан в доставку",
        body: [
            "Здравствуйте, {{name}}!",
            "",
            "Ваш заказ №{{order_id}} передан в доставку.",
            "{{delivery}}",
            "Сумма заказа: {{order_total}}."
        ].join("\n")
    },
    {
        key: "order_done",
        name: "Заказ выполнен",
        sort_order: 3,
        subject: "Заказ №{{order_id}} выполнен",
        body: [
            "Здравствуйте, {{name}}!",
            "",
            "Заказ №{{order_id}} на сумму {{order_total}} выполнен.",
            "Спасибо, что выбираете нас! Будем рады вашему отзыву на сайте {{site_url}}."
        ].join("\n")
    },
    {
        key: "order_cancelled",
        name: "Заказ отменён",
        sort_order: 4,
        subject: "Заказ №{{order_id}} отменён",
        body: [
            "Здравствуйте, {{name}}!",
            "",
            "Заказ №{{order_id}} на сумму {{order_total}} отменён.",
            "Если заказ был оплачен онлайн, возврат средств произойдёт автоматически."
        ].join("\n")
    }
]

const DEFAULT_TEMPLATES_BY_KEY = new Map(DEFAULT_ORDER_EMAIL_TEMPLATES.map((template) => [template.key, template]))

class EmailTemplateError extends Error {
    constructor(message, status) {
        super(message)
        this.status = status
    }
}

const formatPrice = (value) => `${new Intl.NumberFormat("ru-RU").format(Number(value) || 0)} ₽`

const mapTemplate = (row) => ({
    key: row.key,
    name: row.name,
    subject: row.subject,
    body: row.body,
    updatedAt: row.updatedAt ?? row.updated_at ?? null
})

const mapLogRow = (row) => ({
    _id: row.id,
    template_key: row.template_key,
    recipient: row.recipient,
    subject: row.subject,
    body: row.body,
    status: row.status,
    error: row.error,
    order_id: row.order_id,
    createdAt: row.created_at
})

const getEmailTemplates = async () => {
    const { rows } = await query(
        `SELECT key, name, subject, body, sort_order, updated_at AS "updatedAt"
         FROM email_templates
         ORDER BY sort_order ASC, key ASC`
    )
    if (rows.length === 0) return DEFAULT_ORDER_EMAIL_TEMPLATES.map(mapTemplate)
    return rows.map(mapTemplate)
}

const getEmailTemplate = async (key) => {
    const { rows } = await query(
        `SELECT key, name, subject, body, updated_at AS "updatedAt"
         FROM email_templates
         WHERE key = $1`,
        [key]
    )
    if (rows[0]) return mapTemplate(rows[0])
    const fallback = DEFAULT_TEMPLATES_BY_KEY.get(key)
    return fallback ? mapTemplate(fallback) : null
}

const updateEmailTemplate = async (data = {}) => {
    const key = typeof data.key === "string" ? data.key.trim() : ""
    const fallback = DEFAULT_TEMPLATES_BY_KEY.get(key)
    if (!fallback) throw new EmailTemplateError("Шаблон письма не найден", 404)

    const subject = typeof data.subject === "string" ? data.subject.trim() : ""
    const body = typeof data.body === "string" ? data.body.trim() : ""
    if (!subject) throw new EmailTemplateError("Укажите тему письма", 400)
    if (subject.length > 200) throw new EmailTemplateError("Тема письма не длиннее 200 символов", 400)
    if (!body) throw new EmailTemplateError("Укажите текст письма", 400)
    if (body.length > 5000) throw new EmailTemplateError("Текст письма не длиннее 5000 символов", 400)

    await query(
        `INSERT INTO email_templates (key, name, subject, body, sort_order)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (key) DO UPDATE
         SET subject = EXCLUDED.subject, body = EXCLUDED.body, updated_at = now()`,
        [key, fallback.name, subject, body, fallback.sort_order]
    )

    return await getEmailTemplates()
}

const getEmailLog = async (limit = 50) => {
    const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 100)
    const { rows } = await query(
        `SELECT id, template_key, recipient, subject, body, status, error, order_id, created_at
         FROM email_log
         ORDER BY created_at DESC, id DESC
         LIMIT $1`,
        [safeLimit]
    )
    return rows.map(mapLogRow)
}

const logEmail = async ({ templateKey, recipient, subject, body, status, error = "", orderId = null }) => {
    try {
        await query(
            `INSERT INTO email_log (template_key, recipient, subject, body, status, error, order_id)
             VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            [templateKey, recipient, subject, body, status, String(error).slice(0, 500), orderId]
        )
    } catch (logError) {
        console.error("[email] Не удалось записать письмо в журнал:", logError.message)
    }
}

const renderEmailTemplate = (text, variables = {}) => String(text).replace(
    /\{\{\s*(\w+)\s*\}\}/g,
    (match, key) => (Object.prototype.hasOwnProperty.call(variables, key) ? String(variables[key]) : match)
)

const buildOrderVariables = (order, user = null) => {
    const items = Array.isArray(order.items) ? order.items : []
    const itemsText = items
        .map((item) => `• ${item.title} × ${item.quantity} — ${formatPrice(item.total)}`)
        .join("\n") || "—"

    const deliveryText = order.delivery_method === "courier"
        ? `Доставка курьером: ${[order.city, order.address].filter(Boolean).join(", ") || "адрес уточняется"}`
        : `Самовывоз: ${PICKUP_ADDRESS}`

    return {
        name: order.customer_name || user?.name || "покупатель",
        order_id: String(order._id),
        order_total: formatPrice(order.total),
        order_status: ORDER_STATUS_LABELS[order.status] || order.status,
        order_items: itemsText,
        delivery: deliveryText,
        site_url: (process.env.CLIENT_URL || "http://localhost:5173").replace(/\/+$/, "")
    }
}

const textToHtml = (text) => (
    `<div style="font-family: Arial, sans-serif; font-size: 14px; line-height: 1.6; color: #16211d;">` +
    `${mailer.escapeHtml(text).replace(/\n/g, "<br>")}` +
    `</div>`
)

// Отправляет письмо о заказе (или пишет его в журнал в тестовом режиме).
// Никогда не бросает исключение, чтобы сбой почты не ломал оформление/смену статуса заказа.
const sendOrderEmail = async (templateKey, order, recipientEmail) => {
    const recipient = typeof recipientEmail === "string" ? recipientEmail.trim() : ""
    if (!order || !recipient) return { delivered: false, skipped: true }

    try {
        const template = await getEmailTemplate(templateKey)
        if (!template) return { delivered: false, skipped: true }

        const variables = buildOrderVariables(order)
        const subject = renderEmailTemplate(template.subject, variables)
        const body = renderEmailTemplate(template.body, variables)

        if (!mailer.isSmtpEnabled()) {
            console.log(`[email:test] ${templateKey} → ${recipient}: ${subject}`)
            await logEmail({
                templateKey,
                recipient,
                subject,
                body,
                status: "test",
                orderId: order._id
            })
            return { delivered: false, test: true }
        }

        try {
            await mailer.sendMail({ to: recipient, subject, text: body, html: textToHtml(body) })
            await logEmail({ templateKey, recipient, subject, body, status: "sent", orderId: order._id })
            return { delivered: true }
        } catch (sendError) {
            await logEmail({
                templateKey,
                recipient,
                subject,
                body,
                status: "failed",
                error: sendError.message,
                orderId: order._id
            })
            return { delivered: false, error: sendError.message }
        }
    } catch (error) {
        console.error(`[email] Не удалось подготовить письмо ${templateKey}:`, error.message)
        return { delivered: false, error: error.message }
    }
}

module.exports = {
    DEFAULT_ORDER_EMAIL_TEMPLATES,
    ORDER_STATUS_EMAIL_KEYS,
    ORDER_STATUS_LABELS,
    PICKUP_ADDRESS,
    EmailTemplateError,
    getEmailTemplates,
    getEmailTemplate,
    updateEmailTemplate,
    getEmailLog,
    renderEmailTemplate,
    buildOrderVariables,
    sendOrderEmail
}
