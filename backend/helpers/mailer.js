// Отправка писем через SMTP (nodemailer).
// Если SMTP_HOST/SMTP_PORT не заданы, письма не отправляются — контроллер сброса пароля
// работает в тестовом режиме и возвращает ссылку в ответе.

const isSmtpEnabled = () => Boolean(process.env.SMTP_HOST && process.env.SMTP_PORT)

const escapeHtml = (value) => String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")

const getTransporter = () => {
    const nodemailer = require("nodemailer")
    const port = Number(process.env.SMTP_PORT)
    return nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port,
        secure: port === 465,
        auth: process.env.SMTP_USER
            ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS || "" }
            : undefined
    })
}

// Общая отправка письма через SMTP; без SMTP возвращает { delivered: false }
const sendMail = async ({ to, subject, text, html }) => {
    if (!isSmtpEnabled()) return { delivered: false }

    const from = process.env.MAIL_FROM || process.env.SMTP_USER || "no-reply@shop.local"
    await getTransporter().sendMail({ from, to, subject, text, html })
    return { delivered: true }
}

const sendPasswordResetEmail = async ({ to, name, resetUrl, ttlMinutes = 60 }) => {
    if (!isSmtpEnabled()) return { delivered: false }

    const greeting = name ? `Здравствуйте, ${name}!` : "Здравствуйте!"
    const text = [
        greeting,
        "",
        "Вы запросили сброс пароля в интернет-магазине.",
        `Перейдите по ссылке (действует ${ttlMinutes} мин.):`,
        resetUrl,
        "",
        "Если вы не запрашивали сброс, просто проигнорируйте это письмо."
    ].join("\n")

    const html = [
        `<p>${escapeHtml(greeting)}</p>`,
        "<p>Вы запросили сброс пароля в интернет-магазине.</p>",
        `<p><a href="${escapeHtml(resetUrl)}">Сбросить пароль</a> (ссылка действует ${Number(ttlMinutes)} мин.)</p>`,
        "<p>Если вы не запрашивали сброс, просто проигнорируйте это письмо.</p>"
    ].join("")

    return await sendMail({
        to,
        subject: "Сброс пароля в интернет-магазине",
        text,
        html
    })
}

module.exports = { isSmtpEnabled, sendPasswordResetEmail, sendMail, escapeHtml }
