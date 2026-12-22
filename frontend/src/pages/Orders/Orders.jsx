import styled from "styled-components"
import { useEffect, useState } from "react"
import { useDispatch, useSelector } from "react-redux"
import { useNavigate } from "react-router"
import { getOrders } from "../../api"
import { Loader } from "../../components"
import { actionUser } from "../../actions"
import { selectorUser } from "../../selectors"
import { discountCalculation } from "../../utils"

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
            <h2>Мои заказы</h2>

            {isLoading ? <Loader /> :
                error ? <p className="notes error" role="alert">{error}</p> :
                    orders.length === 0 ? <p className="notes">У вас пока нет заказов.</p> :
                        <div className="orders-list">
                            {orders.map(order => (
                                <div className="order-card" key={order._id}>
                                    <div className="order-header">
                                        <p className="order-number">Заказ №{order._id}</p>
                                        <p className="order-date">{formatDate(order.createdAt)}</p>
                                        <p className="order-status">{STATUS_LABELS[order.status] || order.status}</p>
                                    </div>

                                    <div className="order-items">
                                        {order.items.map(item => (
                                            <div className="order-item" key={item._id}>
                                                <p className="item-title">{item.title}</p>
                                                <p className="item-quantity">
                                                    {item.quantity} шт. × {discountCalculation(item.price, item.discount)} ₽
                                                </p>
                                                <p className="item-total">{item.total} ₽</p>
                                            </div>
                                        ))}
                                    </div>

                                    <p className="order-total">Итого: {order.total} ₽</p>
                                </div>
                            ))}
                        </div>}
        </div>
    )
}

export const Orders = styled(OrdersContainer)`
    width: 100%;
    min-height: 300px;
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 20px;

    .notes {
        font-size: 18px;
        color: #555;
    }

    .notes.error {
        color: #c62828;
    }

    .orders-list {
        display: flex;
        flex-direction: column;
        gap: 16px;
    }

    .order-card {
        background-color: #fff;
        border-radius: 15px;
        padding: 20px;
        display: flex;
        flex-direction: column;
        gap: 12px;
    }

    .order-header {
        display: flex;
        align-items: center;
        gap: 20px;
        flex-wrap: wrap;
    }

    .order-number {
        font-size: 18px;
        font-weight: 700;
    }

    .order-date {
        color: #777;
    }

    .order-status {
        margin-left: auto;
        padding: 4px 10px;
        border-radius: 10px;
        background-color: #e8f0ff;
        color: #005bff;
        font-size: 14px;
    }

    .order-items {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 12px 0;
        border-top: 1px solid #eee;
        border-bottom: 1px solid #eee;
    }

    .order-item {
        display: flex;
        align-items: baseline;
        gap: 16px;
    }

    .item-title {
        flex: 1;
    }

    .item-quantity {
        color: #666;
        font-size: 14px;
    }

    .item-total {
        min-width: 90px;
        text-align: right;
        font-weight: 600;
    }

    .order-total {
        align-self: flex-end;
        font-size: 18px;
        font-weight: 700;
    }
`
