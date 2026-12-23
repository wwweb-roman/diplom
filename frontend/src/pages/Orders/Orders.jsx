import styled from "styled-components"
import { useEffect, useState } from "react"
import { useDispatch, useSelector } from "react-redux"
import { useNavigate } from "react-router"
import { getOrders, repeatOrder, createPayment, cancelOrder } from "../../api"
import { Loader, OrderStatusHistory } from "../../components"
import { actionBasket, actionUser, actionToast } from "../../actions"
import { selectorUser } from "../../selectors"
import { discountCalculation, formatPrice, PAYMENT_LABELS, PAYMENT_STATUS_LABELS, PICKUP_ADDRESS } from "../../utils"

const STATUS_LABELS = {
    new: "Новый",
    processing: "В обработке",
    done: "Выполнен",
    cancelled: "Отменён"
}

const CANCEL_REASONS = ["Передумал", "Не могу оплатить", "Изменились сроки доставки", "Другое"]
const CANCELLABLE_STATUSES = ["new", "processing"]

const formatDate = (value) => new Date(value).toLocaleString("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
})

const getDeliveryText = (order) => {
    if (order.delivery_method === "courier") {
        return `Курьер: ${order.city}, ${order.address}`
    }
    return `Самовывоз: ${PICKUP_ADDRESS}`
}

const OrdersContainer = ({ className }) => {
    const dispatch = useDispatch()
    const navigate = useNavigate()
    const user = useSelector(selectorUser)

    const [orders, setOrders] = useState([])
    const [isLoading, setIsLoading] = useState(true)
    const [error, setError] = useState("")
    const [repeatingId, setRepeatingId] = useState(null)
    const [payingId, setPayingId] = useState(null)
    const [cancellingId, setCancellingId] = useState(null)
    const [cancelOrderId, setCancelOrderId] = useState(null)
    const [cancelReason, setCancelReason] = useState(CANCEL_REASONS[0])
    const [actionError, setActionError] = useState({ orderId: null, text: "" })

    const handleRepeat = async (order) => {
        if (repeatingId) return

        setRepeatingId(order._id)
        setActionError({ orderId: null, text: "" })

        try {
            const result = await repeatOrder(order._id)

            if (result.status === 401) {
                localStorage.removeItem("user")
                dispatch(actionUser(null))
                navigate("/login")
                return
            }

            if (result.error) {
                setActionError({ orderId: order._id, text: result.error })
                return
            }

            const { basket, added, adjusted, skipped } = result.data

            if (added.length === 0) {
                const details = skipped.length ? `: ${skipped.map(title => `«${title}»`).join(", ")}` : ""
                setActionError({ orderId: order._id, text: `Не удалось добавить товары — их нет в наличии${details}` })
                return
            }

            dispatch(actionBasket(basket))
            dispatch(actionToast({ message: "Товары из заказа добавлены в корзину", type: "success" }))
            navigate("/basket", {
                state: {
                    repeatNotice: { orderId: order._id, addedCount: added.length, adjusted, skipped }
                }
            })
        } catch {
            setActionError({ orderId: order._id, text: "Не удалось повторить заказ. Попробуйте позже" })
        } finally {
            setRepeatingId(null)
        }
    }

    const handlePay = async (order) => {
        if (payingId) return

        setPayingId(order._id)
        setActionError({ orderId: null, text: "" })

        try {
            const result = await createPayment(order._id)

            if (result.status === 401) {
                localStorage.removeItem("user")
                dispatch(actionUser(null))
                navigate("/login")
                return
            }

            if (result.error) {
                setActionError({ orderId: order._id, text: result.error })
                return
            }

            navigate(`/pay/${result.data._id}`)
        } catch {
            setActionError({ orderId: order._id, text: "Не удалось перейти к оплате. Попробуйте позже" })
        } finally {
            setPayingId(null)
        }
    }

    const handleOpenCancel = (order) => {
        setActionError({ orderId: null, text: "" })
        setCancelReason(CANCEL_REASONS[0])
        setCancelOrderId(order._id)
    }

    const handleCancelOrder = async (order) => {
        if (cancellingId) return

        setCancellingId(order._id)
        setActionError({ orderId: null, text: "" })

        try {
            const result = await cancelOrder(order._id, cancelReason)

            if (result.status === 401) {
                localStorage.removeItem("user")
                dispatch(actionUser(null))
                navigate("/login")
                return
            }

            if (result.error) {
                setCancelOrderId(null)
                setActionError({ orderId: order._id, text: result.error })
                return
            }

            setOrders((prev) => prev.map((item) => (item._id === order._id ? result.data : item)))
            setCancelOrderId(null)
        } catch {
            setCancelOrderId(null)
            setActionError({ orderId: order._id, text: "Не удалось отменить заказ. Попробуйте позже" })
        } finally {
            setCancellingId(null)
        }
    }

    useEffect(() => {
        if (!user) {
            navigate("/login")
            return
        }

        let cancelled = false

        getOrders()
            .then((result) => {
                if (cancelled) return
                if (result.status === 401) {
                    localStorage.removeItem("user")
                    dispatch(actionUser(null))
                    navigate("/login")
                    return
                }
                if (result.error) {
                    setError(result.error)
                    return
                }
                setOrders(result.data)
            })
            .catch(() => {
                if (!cancelled) setError("Не удалось загрузить заказы")
            })
            .finally(() => {
                if (!cancelled) setIsLoading(false)
            })

        return () => {
            cancelled = true
        }
    }, [user, dispatch, navigate])

    return (
        <div className={className}>
            <h1>Мои заказы</h1>

            {isLoading ? <Loader /> :
                error ? <p className="notes error" role="alert">{error}</p> :
                    orders.length === 0 ? (
                        <div className="empty">
                            <h2>У вас пока нет заказов</h2>
                            <p>Когда оформите первый заказ, он появится здесь.</p>
                            <button type="button" className="catalog-link" onClick={() => navigate("/")}>
                                Перейти в каталог
                            </button>
                        </div>
                    ) : (
                        <div className="orders-list">
                            {orders.map(order => (
                                <article className="order-card" key={order._id}>
                                    <div className="order-header">
                                        <div>
                                            <p className="order-number">Заказ №{order._id}</p>
                                            <p className="order-date">{formatDate(order.createdAt)}</p>
                                        </div>
                                        <div className="order-badges">
                                            <p className={`order-status status-${order.status}`}>
                                                {STATUS_LABELS[order.status] || order.status}
                                            </p>
                                            {(order.payment_method === "online" || order.payment_status === "paid" || order.payment_status === "refunded") && (
                                                <p className={`payment-status payment-${order.payment_status}`}>
                                                    {PAYMENT_STATUS_LABELS[order.payment_status] || order.payment_status}
                                                </p>
                                            )}
                                        </div>
                                    </div>

                                    <div className="order-meta">
                                        <div>
                                            <span className="meta-label">Получатель</span>
                                            <span className="meta-value">{order.customer_name || "—"}</span>
                                        </div>
                                        <div>
                                            <span className="meta-label">Телефон</span>
                                            <span className="meta-value">{order.phone || "—"}</span>
                                        </div>
                                        <div>
                                            <span className="meta-label">Доставка</span>
                                            <span className="meta-value">{getDeliveryText(order)}</span>
                                        </div>
                                        <div>
                                            <span className="meta-label">Оплата</span>
                                            <span className="meta-value">{PAYMENT_LABELS[order.payment_method] || "—"}</span>
                                        </div>
                                        {order.paid_at && (
                                            <div>
                                                <span className="meta-label">Оплачено</span>
                                                <span className="meta-value">{formatDate(order.paid_at)}</span>
                                            </div>
                                        )}
                                        {order.comment && (
                                            <div className="wide">
                                                <span className="meta-label">Комментарий</span>
                                                <span className="meta-value">{order.comment}</span>
                                            </div>
                                        )}
                                    </div>

                                    <div className="order-items">
                                        {order.items.map(item => (
                                            <div className="order-item" key={item._id}>
                                                <p className="item-title">{item.title}</p>
                                                <p className="item-quantity">
                                                    {item.quantity} шт. × {formatPrice(discountCalculation(item.price, item.discount))}
                                                </p>
                                                <p className="item-total">{formatPrice(item.total)}</p>
                                            </div>
                                        ))}
                                    </div>

                                    <div className="order-footer">
                                        <div className="order-actions">
                                            {order.payment_method === "online" && order.payment_status === "pending" && order.status !== "cancelled" && (
                                                <button
                                                    type="button"
                                                    className="pay-btn"
                                                    onClick={() => handlePay(order)}
                                                    disabled={payingId === order._id}
                                                >
                                                    {payingId === order._id ? "Переходим…" : "Оплатить заказ"}
                                                </button>
                                            )}
                                            <button
                                                type="button"
                                                className="repeat-btn"
                                                onClick={() => handleRepeat(order)}
                                                disabled={repeatingId === order._id}
                                            >
                                                {repeatingId === order._id ? "Добавляем…" : "Повторить заказ"}
                                            </button>
                                            {CANCELLABLE_STATUSES.includes(order.status) && (
                                                <button
                                                    type="button"
                                                    className="cancel-order-btn"
                                                    onClick={() => handleOpenCancel(order)}
                                                    disabled={cancellingId === order._id}
                                                >
                                                    Отменить заказ
                                                </button>
                                            )}
                                        </div>

                                        <div className="order-summary">
                                            <p className="summary-row">
                                                <span>Товары</span>
                                                <span>{formatPrice(order.items_total)}</span>
                                            </p>
                                            {order.promo_discount > 0 && (
                                                <p className="summary-row promo-row">
                                                    <span>Промокод {order.promo_code}</span>
                                                    <span>−{formatPrice(order.promo_discount)}</span>
                                                </p>
                                            )}
                                            <p className="summary-row">
                                                <span>Доставка</span>
                                                <span>{order.delivery_cost > 0 ? formatPrice(order.delivery_cost) : "бесплатно"}</span>
                                            </p>
                                            <p className="order-total">
                                                <span>Итого</span>
                                                <span>{formatPrice(order.total)}</span>
                                            </p>
                                        </div>
                                    </div>

                                    {cancelOrderId === order._id && (
                                        <div className="cancel-panel" role="group" aria-label={`Отмена заказа №${order._id}`}>
                                            <label htmlFor={`cancel-reason-${order._id}`}>Причина отмены</label>
                                            <select
                                                id={`cancel-reason-${order._id}`}
                                                value={cancelReason}
                                                onChange={(event) => setCancelReason(event.target.value)}
                                                disabled={cancellingId === order._id}
                                            >
                                                {CANCEL_REASONS.map(reason => (
                                                    <option key={reason} value={reason}>{reason}</option>
                                                ))}
                                            </select>
                                            <p className="cancel-hint">
                                                Товары вернутся на склад, а оплата (если заказ оплачен) будет возвращена.
                                            </p>
                                            <div className="cancel-actions">
                                                <button
                                                    type="button"
                                                    className="confirm-cancel-btn"
                                                    onClick={() => handleCancelOrder(order)}
                                                    disabled={cancellingId === order._id}
                                                >
                                                    {cancellingId === order._id ? "Отменяем…" : "Подтвердить отмену"}
                                                </button>
                                                <button
                                                    type="button"
                                                    className="keep-order-btn"
                                                    onClick={() => setCancelOrderId(null)}
                                                    disabled={cancellingId === order._id}
                                                >
                                                    Оставить заказ
                                                </button>
                                            </div>
                                        </div>
                                    )}

                                    {actionError.orderId === order._id && (
                                        <p className="order-action-error" role="alert">{actionError.text}</p>
                                    )}

                                    <OrderStatusHistory history={order.status_history} />
                                </article>
                            ))}
                        </div>
                    )}
        </div>
    )
}

export const Orders = styled(OrdersContainer)`
    width: 100%;
    max-width: var(--container);
    margin: 0 auto;
    padding: 28px 24px 64px;
    min-height: 60vh;
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 20px;

    h1 {
        font-size: 34px;
        font-weight: 800;
        letter-spacing: -0.02em;
        line-height: 1.1;
    }

    .notes {
        font-size: 16px;
        color: var(--muted);
    }

    .notes.error {
        padding: 10px 12px;
        border-radius: var(--radius-sm);
        background-color: var(--danger-tint);
        color: var(--danger);
    }

    .empty {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 10px;
        padding: 32px;
        background-color: var(--surface);
        border: 1px dashed var(--border-strong);
        border-radius: var(--radius-lg);
    }

    .empty h2 {
        font-size: 20px;
        font-weight: 700;
    }

    .empty p {
        font-size: 15px;
        color: var(--muted);
    }

    .catalog-link {
        height: 42px;
        margin-top: 6px;
        padding: 0 18px;
        border-radius: 12px;
        background-color: var(--accent);
        color: #fff;
        font-size: 15px;
        font-weight: 600;
        cursor: pointer;
        transition: background-color 0.15s ease;
    }

    .catalog-link:hover {
        background-color: var(--accent-hover);
    }

    .orders-list {
        display: flex;
        flex-direction: column;
        gap: 16px;
    }

    .order-card {
        display: flex;
        flex-direction: column;
        gap: 14px;
        padding: 22px;
        background-color: var(--surface);
        border: 1px solid var(--border);
        border-radius: var(--radius-lg);
    }

    .order-header {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 16px;
        flex-wrap: wrap;
    }

    .order-number {
        font-size: 18px;
        font-weight: 700;
    }

    .order-date {
        margin-top: 2px;
        font-size: 13px;
        color: var(--muted);
    }

    .order-status {
        padding: 4px 12px;
        border-radius: 999px;
        font-size: 13px;
        font-weight: 600;
        line-height: 1.5;
        background-color: var(--accent-tint);
        color: var(--accent);
    }

    .status-processing {
        background-color: #fff3c4;
        color: #6b5300;
    }

    .status-done {
        background-color: #e4f3e7;
        color: #1e6b3a;
    }

    .status-cancelled {
        background-color: var(--danger-tint);
        color: var(--danger);
    }

    .order-badges {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 8px;
    }

    .payment-status {
        padding: 4px 12px;
        border-radius: 999px;
        font-size: 13px;
        font-weight: 600;
        line-height: 1.5;
        background-color: var(--surface-muted);
        color: var(--muted);
    }

    .payment-pending {
        background-color: #fff3c4;
        color: #6b5300;
    }

    .payment-paid {
        background-color: #e4f3e7;
        color: #1e6b3a;
    }

    .payment-refunded {
        background-color: var(--danger-tint);
        color: var(--danger);
    }

    .order-meta {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 10px 24px;
        padding: 12px 14px;
        border-radius: var(--radius-md);
        background-color: var(--surface-muted);
    }

    .order-meta .wide {
        grid-column: 1 / -1;
    }

    .meta-label {
        display: block;
        margin-bottom: 2px;
        font-size: 12px;
        color: var(--muted);
    }

    .meta-value {
        font-size: 14px;
        font-weight: 500;
        overflow-wrap: anywhere;
    }

    .order-items {
        display: flex;
        flex-direction: column;
        gap: 10px;
        padding: 14px 0;
        border-top: 1px solid var(--border);
        border-bottom: 1px solid var(--border);
    }

    .order-item {
        display: flex;
        align-items: baseline;
        gap: 16px;
    }

    .item-title {
        flex: 1;
        min-width: 0;
    }

    .item-quantity {
        font-size: 14px;
        color: var(--muted);
        white-space: nowrap;
    }

    .item-total {
        min-width: 96px;
        text-align: right;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
    }

    .order-footer {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
        flex-wrap: wrap;
    }

    .order-actions {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 8px;
    }

    .pay-btn,
    .repeat-btn {
        height: 40px;
        padding: 0 16px;
        border-radius: 12px;
        font-size: 14px;
        font-weight: 600;
        cursor: pointer;
        transition: border-color 0.15s ease, background-color 0.15s ease;
    }

    .pay-btn {
        border: 1px solid var(--accent);
        background-color: var(--accent);
        color: #fff;
    }

    .pay-btn:hover:not(:disabled) {
        background-color: var(--accent-hover);
        border-color: var(--accent-hover);
    }

    .repeat-btn {
        border: 1px solid var(--border-strong);
        background-color: var(--surface);
        color: var(--ink);
    }

    .repeat-btn:hover:not(:disabled) {
        border-color: var(--ink);
        background-color: var(--surface-muted);
    }

    .cancel-order-btn {
        height: 40px;
        padding: 0 16px;
        border-radius: 12px;
        border: 1px solid var(--border-strong);
        background-color: var(--surface);
        color: var(--ink);
        font-size: 14px;
        font-weight: 600;
        cursor: pointer;
        transition: border-color 0.15s ease, background-color 0.15s ease, color 0.15s ease;
    }

    .cancel-order-btn:hover:not(:disabled) {
        border-color: var(--danger);
        background-color: var(--danger-tint);
        color: var(--danger);
    }

    .pay-btn:disabled,
    .repeat-btn:disabled,
    .cancel-order-btn:disabled {
        opacity: 0.55;
        cursor: default;
    }

    .cancel-panel {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 12px 14px;
        border: 1px solid #f1c7c2;
        border-radius: var(--radius-md);
        background-color: #fdf3f1;
    }

    .cancel-panel label {
        font-size: 13px;
        font-weight: 600;
    }

    .cancel-panel select {
        width: 100%;
        max-width: 320px;
        height: 40px;
        padding: 0 10px;
        border: 1px solid var(--border-strong);
        border-radius: var(--radius-sm);
        background-color: #fff;
        color: var(--ink);
        font-size: 14px;
        cursor: pointer;
    }

    .cancel-panel select:focus {
        outline: 0;
        border-color: var(--accent);
        box-shadow: 0 0 0 3px rgba(14, 92, 68, 0.14);
    }

    .cancel-hint {
        font-size: 12px;
        line-height: 1.45;
        color: var(--muted);
    }

    .cancel-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
    }

    .confirm-cancel-btn,
    .keep-order-btn {
        height: 38px;
        padding: 0 14px;
        border-radius: 10px;
        font-size: 14px;
        font-weight: 600;
        cursor: pointer;
        transition: background-color 0.15s ease, border-color 0.15s ease;
    }

    .confirm-cancel-btn {
        border: 1px solid var(--danger);
        background-color: var(--danger);
        color: #fff;
    }

    .confirm-cancel-btn:hover:not(:disabled) {
        background-color: #a93227;
        border-color: #a93227;
    }

    .keep-order-btn {
        border: 1px solid var(--border-strong);
        background-color: #fff;
        color: var(--ink);
    }

    .keep-order-btn:hover:not(:disabled) {
        background-color: var(--surface-muted);
        border-color: var(--ink);
    }

    .confirm-cancel-btn:disabled,
    .keep-order-btn:disabled {
        opacity: 0.55;
        cursor: default;
    }

    .order-action-error {
        align-self: flex-start;
        padding: 10px 12px;
        border-radius: var(--radius-sm);
        background-color: var(--danger-tint);
        color: var(--danger);
        font-size: 14px;
        line-height: 1.4;
    }

    .order-summary {
        min-width: 240px;
        display: flex;
        flex-direction: column;
        gap: 6px;
    }

    .summary-row {
        display: flex;
        justify-content: space-between;
        gap: 16px;
        font-size: 14px;
        color: var(--muted);
        font-variant-numeric: tabular-nums;
    }

    .promo-row span:last-child {
        color: var(--accent);
        font-weight: 500;
    }

    .order-total {
        display: flex;
        justify-content: space-between;
        gap: 16px;
        margin-top: 2px;
        padding-top: 8px;
        border-top: 1px solid var(--border);
        font-size: 18px;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
    }

    @media (max-width: 640px) {
        padding: 20px 16px 48px;

        h1 {
            font-size: 28px;
        }

        .order-card {
            padding: 16px;
        }

        .order-meta {
            grid-template-columns: 1fr;
            gap: 8px;
        }

        .order-item {
            flex-wrap: wrap;
            gap: 4px 12px;
        }

        .item-title {
            flex-basis: 100%;
        }

        .item-total {
            margin-left: auto;
        }

        .order-footer {
            align-items: stretch;
        }

        .order-actions {
            width: 100%;
        }

        .order-actions button {
            flex: 1 1 auto;
        }

        .order-summary {
            min-width: 0;
            width: 100%;
        }
    }
`
