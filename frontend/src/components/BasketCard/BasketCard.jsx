import styled from "styled-components"
import PlusSVG from "../../assets/svg/plus.svg?react"
import MinusSVG from "../../assets/svg/minus.svg?react"
import DeleteSVG from "../../assets/svg/delete.svg?react"
import { useSelector } from "react-redux"
import { selectorUser } from "../../selectors"
import { actionBasket, actionGlobalError } from "../../actions"
import { useFetchData } from "../../hooks"
import { deleteProductOnBasket, putSelectedCountProductOnBasket } from "../../api"
import { discountCalculation, formatPrice } from "../../utils"

const BasketCardContainer = ({ className, product }) => {
    const { _id, title, price, image_url, count, discount } = product.product
    const user = useSelector(selectorUser)
    const { fetchData } = useFetchData()

    const unitPrice = discountCalculation(price, discount)
    const canDecrease = product.selected_count > 1
    const canIncrease = product.selected_count < count

    const handleChangeCount = (nextCount) => {
        fetchData(putSelectedCountProductOnBasket, actionGlobalError, actionBasket, [user._id, _id, nextCount])
    }

    const handleClickDeleteProductOnBasket = () => {
        fetchData(deleteProductOnBasket, actionGlobalError, actionBasket, [user._id, _id])
    }

    return (
        <article className={className}>
            <img className="image" src={image_url} alt={title} />

            <div className="info">
                <h3 className="title">{title}</h3>
                <p className="meta">На складе: {count} шт., {formatPrice(unitPrice)} за шт.</p>

                <div className="controls">
                    <div className="stepper">
                        <button
                            type="button"
                            onClick={() => handleChangeCount(product.selected_count - 1)}
                            disabled={!canDecrease}
                            aria-label="Уменьшить количество"
                        >
                            <MinusSVG />
                        </button>
                        <span className="qty">{product.selected_count}</span>
                        <button
                            type="button"
                            onClick={() => handleChangeCount(product.selected_count + 1)}
                            disabled={!canIncrease}
                            aria-label="Увеличить количество"
                        >
                            <PlusSVG />
                        </button>
                    </div>
                    {discount > 0 && <s className="old-price">{formatPrice(price)}</s>}
                </div>
            </div>

            <div className="side">
                <button
                    type="button"
                    className="delete"
                    onClick={handleClickDeleteProductOnBasket}
                    aria-label={`Удалить товар «${title}» из корзины`}
                >
                    <DeleteSVG />
                </button>
                <p className="sum">{formatPrice(unitPrice * product.selected_count)}</p>
            </div>
        </article>
    )
}

export const BasketCard = styled(BasketCardContainer)`
    display: grid;
    grid-template-columns: 104px minmax(0, 1fr) auto;
    align-items: center;
    gap: 16px;
    padding: 16px;
    background-color: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius-lg);

    .image {
        width: 104px;
        height: 104px;
        object-fit: contain;
        padding: 6px;
        border-radius: var(--radius-md);
        border: 1px solid var(--border);
        background-color: #fff;
    }

    .info {
        display: flex;
        flex-direction: column;
        gap: 6px;
        min-width: 0;
    }

    .title {
        font-size: 16px;
        font-weight: 600;
        line-height: 1.35;
    }

    .meta {
        font-size: 13px;
        color: var(--muted);
    }

    .controls {
        display: flex;
        align-items: center;
        gap: 12px;
        margin-top: 4px;
    }

    .old-price {
        font-size: 14px;
        color: var(--muted);
    }

    .stepper {
        display: inline-flex;
        align-items: center;
        gap: 2px;
        padding: 3px;
        border: 1px solid var(--border);
        border-radius: 999px;
    }

    .stepper button {
        width: 30px;
        height: 30px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border-radius: 50%;
        color: var(--ink);
        cursor: pointer;
        transition: background-color 0.15s ease;
    }

    .stepper button:hover:not(:disabled) {
        background-color: var(--surface-muted);
    }

    .stepper button:disabled {
        opacity: 0.35;
        cursor: default;
    }

    .stepper svg {
        width: 18px;
        height: 18px;
    }

    .stepper svg path {
        fill: currentColor;
    }

    .qty {
        min-width: 28px;
        text-align: center;
        font-size: 15px;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
    }

    .side {
        align-self: stretch;
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        justify-content: space-between;
        gap: 12px;
    }

    .delete {
        width: 34px;
        height: 34px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border-radius: 10px;
        color: var(--muted);
        cursor: pointer;
        transition: background-color 0.15s ease, color 0.15s ease;
    }

    .delete:hover {
        background-color: var(--danger-tint);
        color: var(--danger);
    }

    .delete svg {
        width: 18px;
        height: 18px;
    }

    .delete svg path {
        fill: currentColor;
    }

    .sum {
        font-size: 18px;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
    }

    @media (max-width: 640px) {
        grid-template-columns: 72px minmax(0, 1fr);
        gap: 12px;
        padding: 12px;

        .image {
            width: 72px;
            height: 72px;
        }

        .side {
            grid-column: 1 / -1;
            flex-direction: row;
            align-items: center;
        }
    }
`
