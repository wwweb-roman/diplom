import styled from "styled-components"
import { Loader, Search, SectionPathToProduct } from "../../components"
import { useSelector } from "react-redux"
import { selectorBasket, selectorProduct, selectorUser } from "../../selectors"
import { useEffect, useRef } from "react"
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
    const { fetchData, isLoading } = useFetchData()
    const requestedId = useRef(null)

    // Карточка товара доступна всем: гостю показываем товар, а корзину грузим только для авторизованных
    useEffect(() => {
        if (String(product?._id) === String(id) || requestedId.current === String(id)) return
        requestedId.current = String(id)
        fetchData(getProduct, actionGlobalError, actionProduct, [id])
    }, [id, product, fetchData])

    useEffect(() => {
        if (user && !Object.keys(basket).length) {
            fetchData(getBasket, actionGlobalError, actionBasket, [user._id])
        }
    }, [user, basket, fetchData])

    const isBasketReady = !user || Object.keys(basket).length > 0
    const isProductLoading = product !== null && !Object.keys(product).length

    if (isLoading || isProductLoading || !isBasketReady) {
        return <div className={className}><Loader /></div>
    }

    if (product === null) {
        return (
            <div className={className}>
                <Search />
                <div className="not-found">
                    <h1>Товар не найден</h1>
                    <p>Возможно, он был снят с продажи или ссылка устарела.</p>
                    <button type="button" className="btn primary" onClick={() => navigate("/")}>Перейти в каталог</button>
                </div>
            </div>
        )
    }

    const { _id, category, image_url, title, count = 0, price = 0, discount = 0, description = "", specs = [] } = product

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

                    {description && (
                        <section className="details">
                            <h2>Описание</h2>
                            <p className="description-text">{description}</p>
                        </section>
                    )}

                    {specs.length > 0 && (
                        <section className="details">
                            <h2>Характеристики</h2>
                            <dl className="specs">
                                {specs.map((spec, index) => (
                                    <div className="spec-row" key={`${spec.name}-${index}`}>
                                        <dt>{spec.name}</dt>
                                        <dd>{spec.value}</dd>
                                    </div>
                                ))}
                            </dl>
                        </section>
                    )}

                    <p className="article">Артикул: {_id}</p>
                </div>
            </div>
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
        position: sticky;
        top: 88px;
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
        gap: 16px;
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
        margin-top: 2px;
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

    .details {
        display: flex;
        flex-direction: column;
        gap: 10px;
        padding-top: 16px;
        border-top: 1px solid var(--border);
    }

    .details h2 {
        font-size: 16px;
        font-weight: 700;
        letter-spacing: -0.005em;
    }

    .description-text {
        font-size: 15px;
        line-height: 1.6;
    }

    .specs {
        display: flex;
        flex-direction: column;
    }

    .spec-row {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        gap: 16px;
        padding: 8px 0;
        border-bottom: 1px dashed var(--border);
        font-size: 14px;
        line-height: 1.45;
    }

    .spec-row:last-child {
        padding-bottom: 0;
        border-bottom: 0;
    }

    .spec-row dt {
        flex-shrink: 0;
        color: var(--muted);
    }

    .spec-row dd {
        text-align: right;
        font-weight: 500;
    }

    .article {
        margin-top: 2px;
        font-size: 13px;
        color: var(--muted);
    }

    .not-found {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 12px;
        padding: 40px;
        background-color: var(--surface);
        border: 1px dashed var(--border-strong);
        border-radius: var(--radius-lg);
    }

    .not-found h1 {
        font-size: 26px;
    }

    .not-found p {
        color: var(--muted);
    }

    @media (max-width: 860px) {
        .product {
            grid-template-columns: 1fr;
            gap: 20px;
        }

        .media {
            position: static;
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

        .spec-row {
            flex-direction: column;
            gap: 2px;
        }

        .spec-row dd {
            text-align: left;
        }

        .not-found {
            padding: 24px 16px;
        }
    }
`
