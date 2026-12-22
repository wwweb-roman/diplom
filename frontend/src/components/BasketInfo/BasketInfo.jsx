import styled from "styled-components"
import { useState } from "react"
import { useDispatch, useSelector } from "react-redux"
import { useNavigate } from "react-router"
import { selectPriceToBasket, getDiscount, formatPrice } from "../../utils"
import { actionBasket, actionUser } from "../../actions"
import { selectorBasket } from "../../selectors"
import { postOrder } from "../../api"

const BasketInfoContainer = ({ className, products }) => {
    const dispatch = useDispatch()
    const navigate = useNavigate()
    const basket = useSelector(selectorBasket)

    const { priceResult, priceDiscountResult } = selectPriceToBasket(products)
    const discount = getDiscount(priceResult, priceDiscountResult)
    const totalItems = products.reduce((sum, item) => sum + item.selected_count, 0)
    const savings = priceResult - priceDiscountResult

    const [isSubmitting, setIsSubmitting] = useState(false)
    const [orderError, setOrderError] = useState("")
    const [successMessage, setSuccessMessage] = useState("")

    const handleClickPrice = async () => {
        if (!products.length || isSubmitting) return

        setIsSubmitting(true)
        setOrderError("")

        try {
            const result = await postOrder()

            if (result.status === 401) {
                localStorage.removeItem("user")
                dispatch(actionUser(null))
                navigate("/login")
                return
            }

            if (result.error) {
                setOrderError(result.error)
                return
            }

            const order = result.data
            dispatch(actionBasket({ ...basket, products: [] }))
            setSuccessMessage(`Заказ №${order._id} оформлен на сумму ${formatPrice(order.total)}`)
        } catch {
            setOrderError("Не удалось оформить заказ. Попробуйте позже")
        } finally {
            setIsSubmitting(false)
        }
    }

    return (
        <aside className={className}>
            <div className="basket-result">
                <div className="row">
                    <span>Товары ({totalItems})</span>
                    <span>{formatPrice(priceResult)}</span>
                </div>
                <div className="row discount-row">
                    <span>Скидка{products.length ? ` ${discount}%` : ""}</span>
                    <span>{savings > 0 ? `−${formatPrice(savings)}` : formatPrice(0)}</span>
                </div>
                <div className="total-row">
                    <span>К оплате</span>
                    <span>{formatPrice(priceDiscountResult)}</span>
                </div>
            </div>

            {orderError && <p className="order-error" role="alert">{orderError}</p>}
            {successMessage && <p className="order-success" role="status">{successMessage}</p>}

            <button
                type="button"
                onClick={handleClickPrice}
                className="btn-order"
                disabled={!products.length || isSubmitting}
            >
                {isSubmitting ? "Оформляем…" : "Оформить заказ"}
            </button>

            {successMessage && (
                <button type="button" className="orders-link" onClick={() => navigate("/orders")}>
                    Перейти к заказам
                </button>
            )}
        </aside>
    )
}

export const BasketInfo = styled(BasketInfoContainer)`
    position: sticky;
    top: 88px;
    width: 320px;
    flex-shrink: 0;
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding: 20px;
    background-color: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius-lg);

    .basket-result {
        display: flex;
        flex-direction: column;
        gap: 10px;
    }

    .row {
        display: flex;
        justify-content: space-between;
        gap: 12px;
        font-size: 14px;
        color: var(--muted);
        font-variant-numeric: tabular-nums;
    }

    .discount-row span:last-child {
        color: var(--accent);
        font-weight: 500;
    }

    .total-row {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        gap: 12px;
        margin-top: 6px;
        padding-top: 14px;
        border-top: 1px solid var(--border);
        font-size: 17px;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
    }

    .order-error {
        padding: 10px 12px;
        border-radius: var(--radius-sm);
        background-color: var(--danger-tint);
        color: var(--danger);
        font-size: 14px;
        line-height: 1.4;
    }

    .order-success {
        padding: 10px 12px;
        border-radius: var(--radius-sm);
        background-color: var(--accent-tint);
        color: var(--accent);
        font-size: 14px;
        font-weight: 500;
        line-height: 1.4;
    }

    .btn-order {
        width: 100%;
        height: 46px;
        border-radius: 12px;
        background-color: var(--accent);
        color: #fff;
        font-size: 15px;
        font-weight: 600;
        cursor: pointer;
        transition: background-color 0.15s ease;
    }

    .btn-order:hover:not(:disabled) {
        background-color: var(--accent-hover);
    }

    .btn-order:disabled {
        opacity: 0.45;
        cursor: default;
    }

    .orders-link {
        padding: 4px;
        color: var(--accent);
        font-size: 14px;
        font-weight: 600;
        cursor: pointer;
        text-align: center;
    }

    .orders-link:hover {
        text-decoration: underline;
    }

    @media (max-width: 960px) {
        position: static;
        width: 100%;
    }
`
