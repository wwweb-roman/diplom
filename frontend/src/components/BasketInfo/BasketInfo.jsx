import styled from "styled-components"
import { useNavigate } from "react-router"
import { selectPriceToBasket, getDiscount, formatPrice } from "../../utils"

const BasketInfoContainer = ({ className, products }) => {
    const navigate = useNavigate()

    const { priceResult, priceDiscountResult } = selectPriceToBasket(products)
    const discount = getDiscount(priceResult, priceDiscountResult)
    const totalItems = products.reduce((sum, item) => sum + item.selected_count, 0)
    const savings = priceResult - priceDiscountResult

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

            <p className="delivery-note">Доставку и контакты укажете на следующем шаге</p>

            <button
                type="button"
                onClick={() => navigate("/checkout")}
                className="btn-order"
                disabled={!products.length}
            >
                Оформить заказ
            </button>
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

    .delivery-note {
        font-size: 13px;
        line-height: 1.45;
        color: var(--muted);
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

    @media (max-width: 960px) {
        position: static;
        width: 100%;
    }
`
