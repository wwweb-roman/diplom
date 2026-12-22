import styled from "styled-components"
import { Loader, Search, SectionPathToProduct } from "../../components"
import { useSelector } from "react-redux"
import { selectorBasket, selectorProduct, selectorUser } from "../../selectors"
import { useEffect } from "react"
import { getProduct, postProductOnBasket, deleteProductOnBasket, getBasket } from "../../api"
import { useParams, useNavigate } from "react-router"
import { actionProduct, actionGlobalError, actionBasket } from "../../actions"
import { useFetchData } from "../../hooks"
import { discountCalculation, formatPrice } from "../../utils"

const ProductContainer = ({ className }) => {
    const navigate = useNavigate()

    const { id } = useParams()
    const user = useSelector(selectorUser)
    const basket = useSelector(selectorBasket)
    const product = useSelector(selectorProduct)
    const { fetchData, fetchMultiplyData, isLoading } = useFetchData()

    useEffect(() => {

        if (user) {
            const isAnotherProduct = String(product?._id) !== String(id)
            if (!Object.keys(product).length || !Object.keys(basket).length || isAnotherProduct) {
                fetchMultiplyData([getProduct, getBasket], actionGlobalError, [actionProduct, actionBasket], [[id], [user._id]])
            }
        } else {
            navigate("/login")
        }

    }, [user, basket, product, id, fetchMultiplyData, navigate])

    const { _id, category, image_url, title, count = 0, price = 0, discount = 0 } = product

    const finalPrice = discountCalculation(price, discount)
    const inBasket = (basket.products || []).some(item => String(item.product?._id) === String(_id))

    const handleClickAddProductOnBasket = () => {
        if (!user) {
            navigate("/login")
        } else {
            fetchData(postProductOnBasket, actionGlobalError, actionBasket, [user._id, product._id])
        }
    }

    const handleClickDeleteProductOnBasket = () => {
        if (!user) {
            navigate("/login")
        } else {
            fetchData(deleteProductOnBasket, actionGlobalError, actionBasket, [user._id, product._id])
        }
    }

    return (
        <div className={className}>
            {isLoading || !Object.keys(product).length || !Object.keys(basket).length ? <Loader /> : <>
                <Search />
                <SectionPathToProduct _id={_id} category={category?.name || category?.title} />

                <div className="product">
                    <div className="media">
                        <img className="image" src={image_url} alt={title} />
                    </div>

                    <div className="info">
                        <h1>{title}</h1>

                        <div className="price-block">
                            <span className="price">{formatPrice(finalPrice)}</span>
                            {discount > 0 && <>
                                <s className="old-price">{formatPrice(price)}</s>
                                <span className="discount">−{discount}%</span>
                            </>}
                        </div>

                        <p className={count > 0 ? "stock" : "stock out"}>
                            {count > 0 ? `В наличии: ${count} шт.` : "Нет в наличии"}
                        </p>

                        <div className="actions">
                            {inBasket ? (
                                <>
                                    <button type="button" onClick={handleClickDeleteProductOnBasket} className="btn secondary">Убрать из корзины</button>
                                    <button type="button" onClick={() => navigate("/basket")} className="link-btn">Перейти в корзину</button>
                                </>
                            ) : (
                                <button
                                    type="button"
                                    onClick={handleClickAddProductOnBasket}
                                    className="btn primary"
                                    disabled={count === 0}
                                >
                                    Добавить в корзину
                                </button>
                            )}
                        </div>

                        <p className="article">Артикул: {_id}</p>
                    </div>
                </div>
            </>}
        </div>
    )
}

export const Product = styled(ProductContainer)`
    width: 100%;
    max-width: var(--container);
    margin: 0 auto;
    padding: 28px 24px 64px;
    position: relative;
    min-height: 60vh;
    display: flex;
    flex-direction: column;
    gap: 20px;

    .product {
        display: grid;
        grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr);
        gap: 28px;
        align-items: start;
    }

    .media {
        display: flex;
        align-items: center;
        justify-content: center;
        aspect-ratio: 4 / 3;
        padding: 20px;
        background-color: #fff;
        border: 1px solid var(--border);
        border-radius: 24px;
        overflow: hidden;
    }

    .image {
        width: 100%;
        height: 100%;
        object-fit: contain;
    }

    .info {
        display: flex;
        flex-direction: column;
        gap: 18px;
        padding: 8px 0;
    }

    h1 {
        font-size: 30px;
        font-weight: 800;
        line-height: 1.2;
        letter-spacing: -0.015em;
    }

    .price-block {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 12px;
    }

    .price {
        font-size: 34px;
        font-weight: 800;
        letter-spacing: -0.02em;
        font-variant-numeric: tabular-nums;
    }

    .old-price {
        font-size: 18px;
        color: var(--muted);
    }

    .discount {
        padding: 4px 10px;
        border-radius: 999px;
        background-color: var(--highlight);
        color: var(--highlight-ink);
        font-size: 14px;
        font-weight: 700;
    }

    .stock {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        align-self: flex-start;
        padding: 6px 12px;
        border-radius: 999px;
        background-color: var(--accent-tint);
        color: var(--accent);
        font-size: 14px;
        font-weight: 500;
    }

    .stock::before {
        content: "";
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background-color: currentColor;
    }

    .stock.out {
        background-color: var(--danger-tint);
        color: var(--danger);
    }

    .actions {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 14px;
        margin-top: 4px;
    }

    .btn {
        height: 48px;
        padding: 0 22px;
        border-radius: var(--radius-md);
        font-size: 15px;
        font-weight: 600;
        cursor: pointer;
        transition: background-color 0.15s ease, border-color 0.15s ease;
    }

    .btn.primary {
        background-color: var(--accent);
        color: #fff;
    }

    .btn.primary:hover:not(:disabled) {
        background-color: var(--accent-hover);
    }

    .btn.primary:disabled {
        opacity: 0.5;
        cursor: default;
    }

    .btn.secondary {
        background-color: var(--surface);
        border: 1px solid var(--ink);
        color: var(--ink);
    }

    .btn.secondary:hover {
        background-color: var(--surface-muted);
    }

    .link-btn {
        color: var(--accent);
        font-size: 14px;
        font-weight: 600;
        cursor: pointer;
    }

    .link-btn:hover {
        text-decoration: underline;
    }

    .article {
        margin-top: 8px;
        font-size: 13px;
        color: var(--muted);
    }

    @media (max-width: 860px) {
        .product {
            grid-template-columns: 1fr;
            gap: 20px;
        }

        h1 {
            font-size: 24px;
        }

        .price {
            font-size: 28px;
        }
    }

    @media (max-width: 640px) {
        padding: 20px 16px 48px;
    }
`
