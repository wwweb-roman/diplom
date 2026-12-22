import styled from "styled-components"
import { useState } from "react"
import { useDispatch, useSelector } from "react-redux"
import { useNavigate } from "react-router"
import { selectPriceToBasket, getDiscount } from "../../utils"
import { actionBasket, actionUser } from "../../actions"
import { selectorBasket } from "../../selectors"
import { postOrder } from "../../api"

const BasketInfoContainer = ({ className, products }) => {
    const dispatch = useDispatch()
    const navigate = useNavigate()
    const basket = useSelector(selectorBasket)

    const { priceResult, priceDiscountResult } = selectPriceToBasket(products)
    const discount = getDiscount(priceResult, priceDiscountResult)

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
            setSuccessMessage(`Заказ №${order._id} оформлен на сумму ${order.total} ₽`)
        } catch {
            setOrderError("Не удалось оформить заказ. Попробуйте позже")
        } finally {
            setIsSubmitting(false)
        }
    }

    return (
        <div className={className}>
            <div className="basket-result">
                <p>Итого: {priceResult}</p>
                <p>Скидка: {products.length ? discount : 0}%</p>
                <p>Итоговая сумма: {priceDiscountResult}</p>
            </div>

            {orderError && <p className="order-error" role="alert">{orderError}</p>}
            {successMessage && <p className="order-success" role="status">{successMessage}</p>}

            <button
                type="button"
                onClick={handleClickPrice}
                className="btn-order"
                disabled={!products.length || isSubmitting}
            >
                {isSubmitting ? "Оформляем..." : "Оформить заказ"}
            </button>
        </div>
    )
}

export const BasketInfo = styled(BasketInfoContainer)`
    width: 300px;
    display: flex;
    flex-direction: column;
    justify-self: start;
    align-self: start;
    gap: 20px;

    background-color: #fff;
    padding: 20px;
    border-radius: 15px;

    .basket-result {
        display: flex;
        flex-direction: column;
        gap: 10px;
    }

    .order-error {
        padding: 8px 12px;
        border-radius: 10px;
        background-color: #fdecec;
        color: #c62828;
        font-size: 14px;
    }

    .order-success {
        padding: 8px 12px;
        border-radius: 10px;
        background-color: #e8f5e9;
        color: #1b5e20;
        font-size: 14px;
    }

    .btn-order {
        padding: 10px 15px;
        font-size: 16px;
        background-color: #005bff;
        color: #fff;
        border: 0;
        border-radius: 15px;
        cursor: pointer;
    }

    .btn-order:hover {
        opacity: 0.5
    }

    .btn-order:disabled {
        opacity: 0.5;
        cursor: default;
    }
`
