import styled from "styled-components"
import { useState } from "react"
import { useDispatch, useSelector } from "react-redux"
import { Loader } from "../Loader/Loader"
import { OrderStatusHistory } from "../OrderStatusHistory/OrderStatusHistory"
import { putAdminData } from "../../api"
import { actionAdminData } from "../../actions"
import { selectorAdminData } from "../../selectors"
import { discountCalculation, formatPrice, PAYMENT_LABELS, PAYMENT_STATUS_LABELS, PICKUP_ADDRESS } from "../../utils"

const getDeliveryText = (order) => {
    if (order.delivery_method === "courier") {
        return `Курьер: ${order.city}, ${order.address}`
    }
    return `Самовывоз: ${PICKUP_ADDRESS}`
}

const STATUS_OPTIONS = [
    { value: "new", label: "Новый" },
    { value: "processing", label: "В обработке" },
    { value: "done", label: "Выполнен" },
    { value: "cancelled", label: "Отменён" }
]

const formatDate = (value) => new Date(value).toLocaleString("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
})

const AdminOrdersContainer = ({ className }) => {
    const dispatch = useDispatch()
    const orders = useSelector(selectorAdminData)

    const [updatingId, setUpdatingId] = useState(null)
    const [serverError, setServerError] = useState("")

    const handleChangeStatus = async (order, status) => {
        if (status === order.status || updatingId) return

        setUpdatingId(order._id)
        setServerError("")

        try {
            const loaded = await putAdminData("orders", { _id: order._id, status })

            if (loaded.error) {
                setServerError(loaded.error)
                return
            }

            dispatch(actionAdminData(loaded.data))
        } catch {
            setServerError("Не удалось изменить статус заказа")
        } finally {
            setUpdatingId(null)
        }
    }

    if (!Array.isArray(orders)) {
        return <Loader />
    }

    return (
        <div className={className}>
            <div className="section-head">
                <h2>Заказы</h2>
            </div>

            {serverError && <p className="server-error" role="alert">{serverError}</p>}

            {orders.length === 0 ? (
                <div className="empty"><p>Заказов пока нет</p></div>
            ) : (
                <div className="orders-list">
                    {orders.map(order => (
                        <article className="order-card" key={order._id}>
                            <div className="order-header">
                                <div>
                                    <p className="order-number">Заказ №{order._id}</p>
                                    <p className="order-date">{formatDate(order.createdAt)}</p>
                                </div>
                                <p className="order-user">
                                    {order.user_name ? `${order.user_name} (${order.user_login})` : "Пользователь удалён"}
                                </p>

                                <label className="status-label">
                                    <span>Статус</span>
                                    <select
                                        value={order.status}
                                        disabled={updatingId === order._id || order.status === "cancelled"}
                                        title={order.status === "cancelled" ? "Статус отменённого заказа изменить нельзя" : undefined}
                                        onChange={(event) => handleChangeStatus(order, event.target.value)}
                                    >
                                        {STATUS_OPTIONS.map(option => (
                                            <option key={option.value} value={option.value}>{option.label}</option>
                                        ))}
                                    </select>
                                </label>
                            </div>

                            <div className="order-meta">
                                <p><span>Получатель</span>{order.customer_name || "—"}</p>
                                <p><span>Телефон</span>{order.phone || "—"}</p>
                                <p><span>Доставка</span>{getDeliveryText(order)}</p>
                                <p>
                                    <span>Оплата</span>
                                    {PAYMENT_LABELS[order.payment_method] || "—"}
                                    {order.payment_method === "online" && ` · ${PAYMENT_STATUS_LABELS[order.payment_status] || order.payment_status}`}
                                </p>
                                {order.paid_at && <p><span>Оплачен</span>{formatDate(order.paid_at)}</p>}
                                {order.comment && <p className="wide"><span>Комментарий</span>{order.comment}</p>}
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

                            <OrderStatusHistory history={order.status_history} />
                        </article>
                    ))}
                </div>
            )}
        </div>
    )
}

export const AdminOrders = styled(AdminOrdersContainer)`
    display: flex;
    flex-direction: column;
    gap: 16px;
    position: relative;

    .section-head h2 {
        font-size: 22px;
        font-weight: 700;
        letter-spacing: -0.01em;
    }

    .server-error {
        align-self: flex-start;
        padding: 10px 12px;
        border-radius: var(--radius-sm);
        background-color: var(--danger-tint);
        color: var(--danger);
        font-size: 14px;
    }

    .empty {
        padding: 28px 20px;
        text-align: center;
        background-color: var(--surface);
        border: 1px dashed var(--border-strong);
        border-radius: var(--radius-lg);
        color: var(--muted);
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
        align-items: center;
        flex-wrap: wrap;
        gap: 12px 20px;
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

    .order-user {
        font-weight: 600;
        font-size: 14px;
    }

    .status-label {
        margin-left: auto;
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 13px;
        color: var(--muted);
    }

    select {
        height: 38px;
        padding: 0 10px;
        border: 1px solid var(--border-strong);
        border-radius: var(--radius-sm);
        background-color: #fff;
        font-size: 14px;
        font-weight: 500;
        cursor: pointer;
        transition: border-color 0.15s ease, box-shadow 0.15s ease;
    }

    select:focus {
        outline: 0;
        border-color: var(--accent);
        box-shadow: 0 0 0 3px rgba(14, 92, 68, 0.14);
    }

    select:disabled {
        opacity: 0.55;
        cursor: default;
    }

    .order-meta {
        display: flex;
        flex-wrap: wrap;
        gap: 6px 22px;
        padding: 10px 14px;
        border-radius: var(--radius-md);
        background-color: var(--surface-muted);
        font-size: 13px;
        line-height: 1.45;
        color: var(--ink);
    }

    .order-meta p {
        margin: 0;
    }

    .order-meta p span {
        margin-right: 6px;
        color: var(--muted);
    }

    .order-meta .wide {
        flex-basis: 100%;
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

    .order-summary {
        align-self: flex-end;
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
        .order-card {
            padding: 16px;
        }

        .status-label {
            margin-left: 0;
            width: 100%;
            justify-content: space-between;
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

        .order-summary {
            align-self: stretch;
            min-width: 0;
        }
    }
`
