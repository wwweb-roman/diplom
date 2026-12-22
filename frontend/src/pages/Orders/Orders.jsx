import styled from "styled-components"
import { useEffect, useState } from "react"
import { useDispatch, useSelector } from "react-redux"
import { useNavigate } from "react-router"
import { getOrders } from "../../api"
import { Loader } from "../../components"
import { actionUser } from "../../actions"
import { selectorUser } from "../../selectors"
import { discountCalculation, formatPrice } from "../../utils"

const STATUS_LABELS = {
    new: "Новый",
    processing: "В обработке",
    done: "Выполнен",
    cancelled: "Отменён"
}

const formatDate = (value) => new Date(value).toLocaleString("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
})

const OrdersContainer = ({ className }) => {
    const dispatch = useDispatch()
    const navigate = useNavigate()
    const user = useSelector(selectorUser)

    const [orders, setOrders] = useState([])
    const [isLoading, setIsLoading] = useState(true)
    const [error, setError] = useState("")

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
                                        <p className={`order-status status-${order.status}`}>
                                            {STATUS_LABELS[order.status] || order.status}
                                        </p>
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

                                    <p className="order-total">Итого: {formatPrice(order.total)}</p>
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

    .order-total {
        align-self: flex-end;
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
    }
`
