import styled from "styled-components"
import { useEffect, useState } from "react"
import { useDispatch, useSelector } from "react-redux"
import { Loader } from "../Loader/Loader"
import { AutocompleteInput } from "../AutocompleteInput/AutocompleteInput"
import MailSVG from "../../assets/svg/mail.svg?react"
import { getAdminData, putAdminData } from "../../api"
import { actionAdminData } from "../../actions"
import { selectorAdminData } from "../../selectors"
import { EMAIL_SUBJECT_SUGGESTIONS } from "../../utils"

const STATUS_LABELS = {
    sent: "Отправлено",
    test: "Тестовый режим",
    failed: "Ошибка"
}

const formatDate = (value) => new Date(value).toLocaleString("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
})

const AdminEmailsContainer = ({ className }) => {
    const dispatch = useDispatch()
    const log = useSelector(selectorAdminData)

    const [templates, setTemplates] = useState(null)
    const [selectedKey, setSelectedKey] = useState("order_created")
    const [subject, setSubject] = useState("")
    const [body, setBody] = useState("")
    const [loadingTemplates, setLoadingTemplates] = useState(true)
    const [saving, setSaving] = useState(false)
    const [refreshing, setRefreshing] = useState(false)
    const [error, setError] = useState("")
    const [notice, setNotice] = useState("")

    useEffect(() => {
        let cancelled = false
        getAdminData("email-templates")
            .then((result) => {
                if (cancelled) return
                if (result.error) {
                    setError(result.error)
                    return
                }
                const list = Array.isArray(result.data) ? result.data : []
                const first = list.find((template) => template.key === "order_created") || list[0]
                setTemplates(list)
                if (first) {
                    setSelectedKey(first.key)
                    setSubject(first.subject)
                    setBody(first.body)
                }
            })
            .catch(() => {
                if (!cancelled) setError("Не удалось загрузить шаблоны писем")
            })
            .finally(() => {
                if (!cancelled) setLoadingTemplates(false)
            })
        return () => { cancelled = true }
    }, [])

    const emails = Array.isArray(log) ? log : []

    const selectTemplate = (template) => {
        setSelectedKey(template.key)
        setSubject(template.subject)
        setBody(template.body)
        setError("")
        setNotice("")
    }

    const handleSave = async (event) => {
        event.preventDefault()
        if (saving) return

        setSaving(true)
        setError("")
        setNotice("")

        try {
            const result = await putAdminData("email-templates", { key: selectedKey, subject, body })
            if (result.error) {
                setError(result.error)
                return
            }
            const list = Array.isArray(result.data) ? result.data : []
            setTemplates(list)
            const saved = list.find((template) => template.key === selectedKey)
            if (saved) {
                setSubject(saved.subject)
                setBody(saved.body)
            }
            setNotice("Шаблон сохранён")
        } catch {
            setError("Не удалось сохранить шаблон. Попробуйте позже")
        } finally {
            setSaving(false)
        }
    }

    const handleRefreshLog = async () => {
        if (refreshing) return
        setRefreshing(true)
        try {
            const result = await getAdminData("emails")
            if (result.error) {
                setError(result.error)
                return
            }
            dispatch(actionAdminData(result.data))
        } catch {
            setError("Не удалось обновить журнал писем")
        } finally {
            setRefreshing(false)
        }
    }

    return (
        <div className={className}>
            <div className="section-head">
                <h2>Письма о заказах</h2>
            </div>

            <p className="mail-note">
                Письма уходят покупателю при оформлении заказа, передаче в доставку, выполнении и отмене.
                Без настроенного SMTP (переменные <code>SMTP_HOST</code> и <code>SMTP_PORT</code>) работает
                <strong> тестовый режим</strong>: письма не отправляются, а сохраняются в журнале ниже.
            </p>

            {loadingTemplates ? (
                <Loader />
            ) : (
                <div className="emails-layout">
                    <section className="email-card templates-card">
                        <h3>Шаблоны</h3>
                        <div className="template-list" role="group" aria-label="Шаблоны писем">
                            {(templates || []).map((template) => (
                                <button
                                    key={template.key}
                                    type="button"
                                    className={template.key === selectedKey ? "template-tab active" : "template-tab"}
                                    onClick={() => selectTemplate(template)}
                                    aria-pressed={template.key === selectedKey}
                                >
                                    {template.name}
                                </button>
                            ))}
                        </div>
                    </section>

                    <section className="email-card">
                        <form className="email-form" onSubmit={handleSave} noValidate>
                            <div className="field">
                                <label htmlFor="email-template-subject">Тема письма</label>
                                <AutocompleteInput
                                    id="email-template-subject"
                                    type="text"
                                    maxLength={200}
                                    value={subject}
                                    onChange={(event) => setSubject(event.target.value)}
                                    suggestions={EMAIL_SUBJECT_SUGGESTIONS}
                                    listboxLabel="Темы писем"
                                    icon={<MailSVG />}
                                />
                            </div>

                            <div className="field">
                                <label htmlFor="email-template-body">Текст письма</label>
                                <textarea
                                    id="email-template-body"
                                    rows={11}
                                    maxLength={5000}
                                    value={body}
                                    onChange={(event) => setBody(event.target.value)}
                                />
                            </div>

                            <p className="placeholders">
                                Подстановки: <code>{"{{name}}"}</code>, <code>{"{{order_id}}"}</code>,
                                {" "}<code>{"{{order_total}}"}</code>, <code>{"{{order_items}}"}</code>,
                                {" "}<code>{"{{delivery}}"}</code>, <code>{"{{order_status}}"}</code>,
                                {" "}<code>{"{{site_url}}"}</code>
                            </p>

                            {error && <p className="form-error" role="alert">{error}</p>}
                            {notice && <p className="form-notice" role="status">{notice}</p>}

                            <button type="submit" className="save-btn" disabled={saving}>
                                {saving ? "Сохраняем…" : "Сохранить шаблон"}
                            </button>
                        </form>
                    </section>
                </div>
            )}

            <section className="email-card">
                <div className="log-head">
                    <h3>Журнал писем</h3>
                    <button type="button" className="refresh-btn" onClick={handleRefreshLog} disabled={refreshing}>
                        {refreshing ? "Обновляем…" : "Обновить"}
                    </button>
                </div>

                {emails.length === 0 ? (
                    <p className="empty-note">Писем пока нет — они появятся после оформления или смены статуса заказа.</p>
                ) : (
                    <div className="email-log">
                        {emails.map((email) => (
                            <article className="log-row" key={email._id}>
                                <div className="log-top">
                                    <span className={`log-status status-${email.status}`}>
                                        {STATUS_LABELS[email.status] || email.status}
                                    </span>
                                    <p className="log-subject">{email.subject}</p>
                                    <p className="log-recipient">{email.recipient}</p>
                                    <p className="log-date">{formatDate(email.createdAt)}</p>
                                </div>
                                {email.error && <p className="log-error">Ошибка отправки: {email.error}</p>}
                                <details className="log-details">
                                    <summary>Текст письма</summary>
                                    <pre>{email.body}</pre>
                                </details>
                            </article>
                        ))}
                    </div>
                )}
            </section>
        </div>
    )
}

export const AdminEmails = styled(AdminEmailsContainer)`
    display: flex;
    flex-direction: column;
    gap: 16px;

    .section-head h2 {
        font-size: 22px;
        font-weight: 700;
        letter-spacing: -0.01em;
    }

    .mail-note {
        padding: 12px 16px;
        border: 1px solid var(--border);
        border-radius: var(--radius-md);
        background-color: var(--accent-tint);
        color: var(--ink);
        font-size: 13px;
        line-height: 1.55;
    }

    code {
        font-family: "Consolas", "Courier New", monospace;
        font-size: 12px;
        padding: 1px 4px;
        border-radius: 4px;
        background-color: rgba(22, 33, 29, 0.07);
    }

    .emails-layout {
        display: grid;
        grid-template-columns: 250px minmax(0, 1fr);
        gap: 16px;
        align-items: start;
    }

    .email-card {
        display: flex;
        flex-direction: column;
        gap: 12px;
        padding: 18px 20px;
        background-color: var(--surface);
        border: 1px solid var(--border);
        border-radius: var(--radius-lg);
        min-width: 0;
    }

    .email-card h3 {
        font-size: 16px;
        font-weight: 700;
    }

    .template-list {
        display: flex;
        flex-direction: column;
        gap: 6px;
    }

    .template-tab {
        width: 100%;
        padding: 10px 12px;
        border-radius: 10px;
        text-align: left;
        font-size: 14px;
        font-weight: 500;
        line-height: 1.35;
        color: var(--ink);
        cursor: pointer;
        transition: background-color 0.15s ease, color 0.15s ease;
    }

    .template-tab:hover {
        background-color: var(--surface-muted);
    }

    .template-tab.active {
        background-color: var(--accent);
        color: #fff;
        font-weight: 600;
    }

    .email-form {
        display: flex;
        flex-direction: column;
        gap: 12px;
    }

    .field {
        display: flex;
        flex-direction: column;
        gap: 6px;
    }

    .field label {
        font-size: 13px;
        font-weight: 600;
    }

    .field input,
    .field textarea {
        width: 100%;
        padding: 10px 12px;
        border: 1px solid var(--border-strong);
        border-radius: var(--radius-sm);
        background-color: #fff;
        color: var(--ink);
        font-size: 14px;
        line-height: 1.5;
        transition: border-color 0.15s ease, box-shadow 0.15s ease;
    }

    .field textarea {
        resize: vertical;
        min-height: 210px;
        font-family: inherit;
    }

    .field input:focus,
    .field textarea:focus {
        outline: 0;
        border-color: var(--accent);
        box-shadow: 0 0 0 3px rgba(14, 92, 68, 0.14);
    }

    .placeholders {
        font-size: 12px;
        line-height: 1.9;
        color: var(--muted);
    }

    .form-error {
        padding: 9px 12px;
        border-radius: var(--radius-sm);
        background-color: var(--danger-tint);
        color: var(--danger);
        font-size: 13px;
        line-height: 1.4;
    }

    .form-notice {
        padding: 9px 12px;
        border-radius: var(--radius-sm);
        background-color: var(--accent-tint);
        color: var(--accent);
        font-size: 13px;
        font-weight: 500;
        line-height: 1.4;
    }

    .save-btn {
        align-self: flex-start;
        min-width: 200px;
        height: 42px;
        padding: 0 20px;
        border-radius: 12px;
        background-color: var(--accent);
        color: #fff;
        font-size: 14px;
        font-weight: 600;
        cursor: pointer;
        transition: background-color 0.15s ease;
    }

    .save-btn:hover:not(:disabled) {
        background-color: var(--accent-hover);
    }

    .save-btn:disabled {
        opacity: 0.55;
        cursor: default;
    }

    .log-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
    }

    .refresh-btn {
        padding: 6px 10px;
        border-radius: 10px;
        color: var(--accent);
        font-size: 13px;
        font-weight: 600;
        cursor: pointer;
    }

    .refresh-btn:hover:not(:disabled) {
        background-color: var(--accent-tint);
    }

    .refresh-btn:disabled {
        opacity: 0.55;
        cursor: default;
    }

    .empty-note {
        font-size: 14px;
        color: var(--muted);
    }

    .email-log {
        display: flex;
        flex-direction: column;
    }

    .log-row {
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding: 12px 0;
        border-bottom: 1px solid var(--border);
    }

    .log-row:first-child {
        padding-top: 0;
    }

    .log-row:last-child {
        padding-bottom: 0;
        border-bottom: 0;
    }

    .log-top {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 6px 12px;
        font-size: 14px;
    }

    .log-status {
        padding: 3px 10px;
        border-radius: 999px;
        font-size: 12px;
        font-weight: 600;
        white-space: nowrap;
        background-color: var(--accent-tint);
        color: var(--accent);
    }

    .log-status.status-test {
        background-color: #fff3c4;
        color: #6b5300;
    }

    .log-status.status-failed {
        background-color: var(--danger-tint);
        color: var(--danger);
    }

    .log-subject {
        font-weight: 600;
        overflow-wrap: anywhere;
    }

    .log-recipient,
    .log-date {
        font-size: 13px;
        color: var(--muted);
        overflow-wrap: anywhere;
    }

    .log-date {
        margin-left: auto;
        white-space: nowrap;
    }

    .log-error {
        font-size: 13px;
        color: var(--danger);
    }

    .log-details summary {
        width: fit-content;
        font-size: 13px;
        color: var(--accent);
        cursor: pointer;
    }

    .log-details pre {
        margin-top: 8px;
        padding: 12px 14px;
        border: 1px solid var(--border);
        border-radius: var(--radius-sm);
        background-color: var(--surface-muted);
        font-family: inherit;
        font-size: 13px;
        line-height: 1.55;
        white-space: pre-wrap;
        overflow-wrap: anywhere;
    }

    @media (max-width: 860px) {
        .emails-layout {
            grid-template-columns: 1fr;
        }

        .template-list {
            flex-direction: row;
            flex-wrap: wrap;
        }

        .template-tab {
            width: auto;
        }
    }

    @media (max-width: 640px) {
        .email-card {
            padding: 16px;
        }

        .log-date {
            margin-left: 0;
        }

        .save-btn {
            width: 100%;
        }
    }
`
