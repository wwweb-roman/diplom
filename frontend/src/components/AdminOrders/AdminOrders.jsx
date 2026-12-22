import styled from "styled-components"
import { useState } from "react"
import { useDispatch, useSelector } from "react-redux"
import { Loader } from "../Loader/Loader"
import { putAdminData } from "../../api"
import { actionAdminData } from "../../actions"
import { selectorAdminData } from "../../selectors"
import { discountCalculation } from "../../utils"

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
            <h2>Заказы</h2>

            {serverError && <p className="server-error" role="alert">{serverError}</p>}

            {orders.length === 0 ? <p className="notes">Заказов пока нет.</p> :
                <div className="orders-list">
                    {orders.map(order => (
                        <div className="order-card" key={order._id}>
                            <div className="order-header">
                                <p className="order-number">Заказ №{order._id}</p>
                                <p className="order-date">{formatDate(order.createdAt)}</p>
                                <p className="order-user">
                                    {order.user_name ? `${order.user_name} (${order.user_login})` : "Пользователь удалён"}
                                </p>

                                <label className="status-label">
                                    Статус:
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

export const AdminOrders = styled(AdminOrdersContainer)`
    display: flex;
    flex-direction: column;
    gap: 20px;

    .notes {
        font-size: 18px;
        color: #555;
    }

    .server-error {
        align-self: start;
        padding: 8px 12px;
        border-radius: 10px;
        background-color: #fdecec;
        color: #c62828;
        font-size: 14px;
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

    .order-user {
        font-weight: 600;
    }

    .status-label {
        margin-left: auto;
        display: flex;
        align-items: center;
        gap: 10px;
        font-size: 14px;
        color: #555;
    }

    select {
        padding: 6px 10px;
        border-radius: 10px;
        border: 1px solid #005bff;
        background-color: #fff;
        font-family: inherit;
        font-size: 14px;
        cursor: pointer;
    }

    select:disabled {
        opacity: 0.6;
        cursor: default;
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
