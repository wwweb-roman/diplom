import styled from "styled-components"
import { useEffect, useRef, useState } from "react"
import { useDispatch } from "react-redux"
import { useNavigate } from "react-router"
import { Loader } from "../../components"
import { getPublicPromoCodes } from "../../api"
import { actionToast } from "../../actions"
import { formatPrice } from "../../utils"

const formatDateOnly = (value) => {
    const [year, month, day] = String(value).split("-")
    return year && month && day ? `${day}.${month}.${year}` : String(value)
}

const getPromoDescription = (promo) => (
    promo.min_order_total > 0
        ? `При заказе от ${formatPrice(promo.min_order_total)}. Скидка применяется к стоимости товаров, доставка рассчитывается отдельно.`
        : "Без минимальной суммы. Скидка применяется к стоимости товаров, доставка рассчитывается отдельно."
)

const PromoContainer = ({ className }) => {
    const dispatch = useDispatch()
    const navigate = useNavigate()

    const [promos, setPromos] = useState(null)
    const [error, setError] = useState("")
    const [copiedCode, setCopiedCode] = useState("")
    const copiedTimer = useRef(null)

    useEffect(() => {
        let cancelled = false
        getPublicPromoCodes()
            .then((result) => {
                if (cancelled) return
                if (result.error || !Array.isArray(result.data)) {
                    setError(result.error || "Не удалось загрузить акции")
                    setPromos([])
                    return
                }
                setPromos(result.data)
            })
            .catch(() => {
                if (!cancelled) {
                    setError("Не удалось загрузить акции")
                    setPromos([])
                }
            })
        return () => {
            cancelled = true
            if (copiedTimer.current) clearTimeout(copiedTimer.current)
        }
    }, [])

    const handleCopy = async (code) => {
        let copied = false
        try {
            if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
                await navigator.clipboard.writeText(code)
                copied = true
            }
        } catch {
            copied = false
        }

        // Резервный способ для браузеров без Clipboard API
        if (!copied) {
            try {
                const textarea = document.createElement("textarea")
                textarea.value = code
                textarea.setAttribute("readonly", "")
                textarea.style.position = "fixed"
                textarea.style.opacity = "0"
                document.body.appendChild(textarea)
                textarea.select()
                copied = Boolean(document.execCommand && document.execCommand("copy"))
                document.body.removeChild(textarea)
            } catch {
                copied = false
            }
        }

        if (!copied) {
            // Если браузер запретил доступ к буферу — выделяем код, чтобы его можно было скопировать вручную
            try {
                const node = Array.from(document.querySelectorAll(".promo-code")).find((el) => el.textContent === code)
                if (node && window.getSelection) {
                    const range = document.createRange()
                    range.selectNodeContents(node)
                    const selection = window.getSelection()
                    selection.removeAllRanges()
                    selection.addRange(range)
                }
            } catch {
                // выделение — необязательный шаг
            }
            dispatch(actionToast({
                message: `Не удалось скопировать автоматически: код ${code} выделен — нажмите Ctrl+C`,
                type: "error"
            }))
            return
        }

        setCopiedCode(code)
        dispatch(actionToast({ message: `Промокод ${code} скопирован`, type: "success" }))

        if (copiedTimer.current) clearTimeout(copiedTimer.current)
        copiedTimer.current = setTimeout(() => setCopiedCode(""), 2000)
    }

    if (promos === null) {
        return <div className={className}><Loader /></div>
    }

    return (
        <div className={className}>
            <header className="promo-hero">
                <div>
                    <p className="eyebrow">Выгодные предложения</p>
                    <h1>Акции и промокоды</h1>
                    <p className="lead">
                        Выберите акцию, скопируйте промокод и укажите его при оформлении заказа — скидка
                        применится к сумме товаров.
                    </p>
                </div>
                <button type="button" className="catalog-btn" onClick={() => navigate("/")}>
                    Перейти в каталог
                </button>
            </header>

            {error && <p className="promo-error" role="alert">{error}</p>}

            {promos.length === 0 && !error ? (
                <div className="promo-empty">
                    <h2>Сейчас активных акций нет</h2>
                    <p>Заглядывайте позже — мы регулярно запускаем новые предложения.</p>
                </div>
            ) : (
                <div className="promo-grid">
                    {promos.map((promo, index) => (
                        <article
                            className={`promo-card promo-card-${index % 2 === 0 ? "green" : "yellow"}`}
                            key={promo.code}
                        >
                            <div className="promo-value">
                                <span className="promo-percent">−{promo.discount_percent}%</span>
                                <span className="promo-caption">на товары</span>
                            </div>

                            <div className="promo-body">
                                <span className="promo-tag">
                                    {promo.discount_percent >= 15 ? "Максимальная выгода" : "Приятная скидка"}
                                </span>
                                <h2>Скидка {promo.discount_percent}% на заказ</h2>
                                <p className="promo-desc">{getPromoDescription(promo)}</p>

                                <dl className="promo-meta">
                                    <div>
                                        <dt>Срок действия</dt>
                                        <dd>{promo.expires_at ? `до ${formatDateOnly(promo.expires_at)}` : "без ограничения"}</dd>
                                    </div>
                                    {promo.remaining_uses !== null && (
                                        <div>
                                            <dt>Осталось использований</dt>
                                            <dd>{promo.remaining_uses}</dd>
                                        </div>
                                    )}
                                </dl>

                                <div className="promo-code-row">
                                    <code className="promo-code">{promo.code}</code>
                                    <button
                                        type="button"
                                        className={copiedCode === promo.code ? "copy-btn copied" : "copy-btn"}
                                        onClick={() => handleCopy(promo.code)}
                                        aria-label={copiedCode === promo.code ? `Промокод ${promo.code} скопирован` : `Скопировать промокод ${promo.code}`}
                                    >
                                        {copiedCode === promo.code ? "Скопировано ✓" : "Скопировать"}
                                    </button>
                                </div>
                            </div>
                        </article>
                    ))}
                </div>
            )}

            <section className="promo-how" aria-labelledby="promo-how-title">
                <h2 id="promo-how-title">Как применить промокод</h2>
                <ol>
                    <li>Скопируйте код на этой странице.</li>
                    <li>Добавьте товары в корзину и перейдите к оформлению заказа.</li>
                    <li>В блоке «Промокод» вставьте код и нажмите «Применить» — сумма пересчитается сразу.</li>
                </ol>
            </section>
        </div>
    )
}

export const Promo = styled(PromoContainer)`
    width: 100%;
    max-width: var(--container);
    margin: 0 auto;
    padding: 28px 24px 64px;
    display: flex;
    flex-direction: column;
    gap: 22px;

    .promo-hero {
        display: flex;
        align-items: flex-end;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 16px 24px;
    }

    .eyebrow {
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: var(--accent);
    }

    h1 {
        margin-top: 6px;
        font-size: 34px;
        font-weight: 800;
        letter-spacing: -0.02em;
        line-height: 1.1;
    }

    .lead {
        max-width: 620px;
        margin-top: 10px;
        font-size: 15px;
        line-height: 1.55;
        color: var(--muted);
    }

    .catalog-btn {
        height: 44px;
        padding: 0 18px;
        border-radius: 12px;
        background-color: var(--accent);
        color: #fff;
        font-size: 14px;
        font-weight: 600;
        white-space: nowrap;
        cursor: pointer;
        transition: background-color 0.15s ease;
    }

    .catalog-btn:hover {
        background-color: var(--accent-hover);
    }

    .promo-error {
        padding: 12px 14px;
        border-radius: var(--radius-md);
        background-color: var(--danger-tint);
        color: var(--danger);
        font-size: 14px;
    }

    .promo-empty {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 8px;
        padding: 48px 20px;
        text-align: center;
        background-color: var(--surface);
        border: 1px dashed var(--border-strong);
        border-radius: var(--radius-lg);
    }

    .promo-empty h2 {
        font-size: 20px;
        font-weight: 700;
    }

    .promo-empty p {
        font-size: 14px;
        color: var(--muted);
    }

    .promo-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 20px;
    }

    .promo-card {
        display: grid;
        grid-template-columns: 148px minmax(0, 1fr);
        background-color: var(--surface);
        border: 1px solid var(--border);
        border-radius: 22px;
        overflow: hidden;
        box-shadow: 0 1px 2px rgba(22, 33, 29, 0.03);
    }

    .promo-value {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 6px;
        padding: 20px 14px;
        text-align: center;
    }

    .promo-card-green .promo-value {
        background: linear-gradient(150deg, #0e5c44 0%, #16805f 100%);
        color: #fff;
    }

    .promo-card-yellow .promo-value {
        background: linear-gradient(150deg, #ffe27a 0%, #ffd447 100%);
        color: #2b2400;
    }

    .promo-percent {
        font-size: 36px;
        font-weight: 800;
        letter-spacing: -0.03em;
        line-height: 1;
        font-variant-numeric: tabular-nums;
    }

    .promo-caption {
        font-size: 12px;
        font-weight: 600;
        opacity: 0.8;
        text-transform: uppercase;
        letter-spacing: 0.06em;
    }

    .promo-body {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 18px 20px;
        min-width: 0;
    }

    .promo-tag {
        align-self: flex-start;
        padding: 3px 9px;
        border-radius: 999px;
        background-color: var(--accent-tint);
        color: var(--accent);
        font-size: 11px;
        font-weight: 700;
        line-height: 1.35;
    }

    .promo-body h2 {
        font-size: 20px;
        font-weight: 800;
        letter-spacing: -0.015em;
        line-height: 1.2;
    }

    .promo-desc {
        font-size: 13px;
        line-height: 1.5;
        color: var(--muted);
    }

    .promo-meta {
        display: flex;
        flex-wrap: wrap;
        gap: 8px 22px;
        margin-top: 2px;
    }

    .promo-meta dt {
        font-size: 11px;
        font-weight: 600;
        letter-spacing: 0.04em;
        text-transform: uppercase;
        color: var(--muted);
    }

    .promo-meta dd {
        margin-top: 2px;
        font-size: 14px;
        font-weight: 600;
    }

    .promo-code-row {
        display: flex;
        align-items: center;
        gap: 10px;
        margin-top: auto;
        padding-top: 8px;
    }

    .promo-code {
        flex: 1;
        min-width: 0;
        height: 44px;
        display: flex;
        align-items: center;
        padding: 0 14px;
        border: 1px dashed var(--border-strong);
        border-radius: 12px;
        background-color: var(--surface-muted);
        font-family: "Consolas", "Courier New", monospace;
        font-size: 18px;
        font-weight: 700;
        letter-spacing: 0.08em;
    }

    .copy-btn {
        height: 44px;
        padding: 0 16px;
        border-radius: 12px;
        background-color: var(--accent);
        color: #fff;
        font-size: 14px;
        font-weight: 600;
        white-space: nowrap;
        cursor: pointer;
        transition: background-color 0.15s ease;
    }

    .copy-btn:hover {
        background-color: var(--accent-hover);
    }

    .copy-btn.copied {
        background-color: #2e8b57;
    }

    .promo-how {
        padding: 20px 24px;
        background-color: var(--surface);
        border: 1px solid var(--border);
        border-radius: var(--radius-lg);
    }

    .promo-how h2 {
        font-size: 18px;
        font-weight: 700;
    }

    .promo-how ol {
        display: flex;
        flex-direction: column;
        gap: 6px;
        margin-top: 10px;
        padding-left: 20px;
        font-size: 14px;
        line-height: 1.55;
        color: var(--ink);
    }

    @media (max-width: 960px) {
        .promo-grid {
            grid-template-columns: 1fr;
        }
    }

    @media (max-width: 640px) {
        padding: 20px 16px 48px;
        gap: 18px;

        h1 {
            font-size: 28px;
        }

        .promo-card {
            grid-template-columns: 1fr;
        }

        .promo-value {
            flex-direction: row;
            align-items: baseline;
            gap: 10px;
            padding: 14px 18px;
        }

        .promo-percent {
            font-size: 30px;
        }

        .promo-body {
            padding: 16px;
        }

        .promo-code-row {
            flex-wrap: wrap;
        }

        .copy-btn {
            width: 100%;
        }
    }
`
