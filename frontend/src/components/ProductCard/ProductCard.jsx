import styled from "styled-components"
import { useState } from "react"
import { useNavigate } from "react-router"
import { useDispatch, useSelector } from "react-redux"
import { actionProduct, actionGlobalError, actionUser, actionFavorites, actionBasket, actionToast } from "../../actions"
import { selectorUser, selectorFavorites, selectorBasket } from "../../selectors"
import { postFavorite, deleteFavorite, postProductOnBasket } from "../../api"
import { discountCalculation, formatPrice } from "../../utils"
import { RatingStars } from "../RatingStars/RatingStars"
import { ProductBadges } from "../ProductBadges/ProductBadges"
import HeartSVG from "../../assets/svg/heart.svg?react"

const ProductCardContainer = ({ className, product }) => {

    const { _id, title, price, image_url, count, discount, rating_average = 0, rating_count = 0, badges = [] } = product

    const navigate = useNavigate()
    const dispatch = useDispatch()
    const user = useSelector(selectorUser)
    const favorites = useSelector(selectorFavorites)
    const basket = useSelector(selectorBasket)

    const [favoritePending, setFavoritePending] = useState(false)
    const [basketPending, setBasketPending] = useState(false)

    const finalPrice = discountCalculation(price, discount)
    const isFavorite = favorites.includes(_id)
    const isOutOfStock = count === 0
    const inBasket = (basket?.products || []).some(item => String(item.product?._id) === String(_id))

    const handleClickProduct = () => {
        dispatch(actionProduct(product))
        navigate(`/product/${_id}`)
    }

    const handleBasketClick = async () => {
        if (!user) {
            navigate("/login")
            return
        }
        // Товар уже в корзине — кнопка ведёт к оформлению заказа
        if (inBasket) {
            navigate("/basket")
            return
        }
        if (basketPending || isOutOfStock) return

        setBasketPending(true)
        try {
            const result = await postProductOnBasket(user._id, _id)

            if (result.status === 401) {
                localStorage.removeItem("user")
                dispatch(actionUser(null))
                navigate("/login")
                return
            }
            if (result.error) {
                dispatch(actionGlobalError(result.error))
                navigate("/errors")
                return
            }

            dispatch(actionBasket(result.data))
            dispatch(actionToast({ message: `«${title}» добавлен в корзину`, type: "success" }))
        } catch {
            dispatch(actionGlobalError("Не удалось добавить товар в корзину"))
            navigate("/errors")
        } finally {
            setBasketPending(false)
        }
    }

    const handleToggleFavorite = async () => {
        if (!user) {
            navigate("/login")
            return
        }
        if (favoritePending) return

        setFavoritePending(true)
        try {
            const result = isFavorite ? await deleteFavorite(_id) : await postFavorite(_id)

            if (result.status === 401) {
                localStorage.removeItem("user")
                dispatch(actionUser(null))
                navigate("/login")
                return
            }
            if (result.error) {
                dispatch(actionGlobalError(result.error))
                navigate("/errors")
                return
            }

            dispatch(actionFavorites(result.data.ids))
            dispatch(actionToast({
                message: isFavorite ? `«${title}» удалён из избранного` : `«${title}» добавлен в избранное`,
                type: isFavorite ? "info" : "success"
            }))
        } catch {
            dispatch(actionGlobalError("Не удалось обновить избранное"))
            navigate("/errors")
        } finally {
            setFavoritePending(false)
        }
    }

    return (
        <article className={className}>
            <div className="media">
                <button
                    type="button"
                    className="media-open"
                    onClick={handleClickProduct}
                    aria-label={`Открыть карточку товара «${title}»`}
                >
                    <img className="image" src={image_url} alt={title} loading="lazy" />
                </button>
                <div className="media-badges">
                    <ProductBadges badges={badges} />
                    {discount > 0 && <span className="discount">−{discount}%</span>}
                </div>
                <button
                    type="button"
                    className={isFavorite ? "favorite-btn active" : "favorite-btn"}
                    onClick={handleToggleFavorite}
                    disabled={favoritePending}
                    aria-pressed={isFavorite}
                    aria-label={isFavorite ? `Убрать «${title}» из избранного` : `Добавить «${title}» в избранное`}
                    title={isFavorite ? "Убрать из избранного" : "В избранное"}
                >
                    <HeartSVG aria-hidden="true" />
                </button>
            </div>
            <div className="body">
                <h3 title={title}>{title}</h3>
                {rating_count > 0 && (
                    <div className="rating-row">
                        <RatingStars rating={rating_average} size={14} />
                        <span className="rating-value">{Number(rating_average).toFixed(1)}</span>
                        <span className="rating-count">({rating_count})</span>
                    </div>
                )}
                <div className="price-row">
                    <span className="price">{formatPrice(finalPrice)}</span>
                    {discount > 0 && <s className="old-price">{formatPrice(price)}</s>}
                </div>
                <div className="actions">
                    <button
                        type="button"
                        className={inBasket ? "btn-basket in-basket" : "btn-basket"}
                        onClick={handleBasketClick}
                        disabled={basketPending || (!inBasket && isOutOfStock)}
                    >
                        {inBasket
                            ? "В корзине"
                            : isOutOfStock
                                ? "Нет в наличии"
                                : basketPending ? "Добавляем…" : "В корзину"}
                    </button>
                    <button type="button" className="btn-open-card" onClick={handleClickProduct}>Подробнее</button>
                </div>
            </div>
        </article>
    )
}

export const ProductCard = styled(ProductCardContainer)`
    display: flex;
    flex-direction: column;
    background-color: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius-lg);
    overflow: hidden;
    transition: border-color 0.15s ease, box-shadow 0.15s ease, transform 0.15s ease;

    &:hover {
        border-color: var(--border-strong);
        box-shadow: var(--shadow-card);
        transform: translateY(-2px);
    }

    .media {
        position: relative;
        aspect-ratio: 4 / 3;
        background-color: #fff;
        border-bottom: 1px solid var(--border);
        overflow: hidden;
    }

    .media-open {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        display: block;
        padding: 0;
        background-color: #fff;
        cursor: pointer;
    }

    .image {
        width: 100%;
        height: 100%;
        object-fit: contain;
        padding: 12px;
        transition: transform 0.25s ease;
    }

    .media-open:hover .image,
    .media-open:focus-visible .image {
        transform: scale(1.04);
    }

    .media-badges {
        position: absolute;
        top: 12px;
        left: 12px;
        z-index: 1;
        max-width: calc(100% - 68px);
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 6px;
        pointer-events: none;
    }

    .discount {
        align-self: flex-start;
        padding: 4px 10px;
        border-radius: 999px;
        background-color: var(--highlight);
        color: var(--highlight-ink);
        font-size: 13px;
        font-weight: 700;
        line-height: 1.3;
        white-space: nowrap;
    }

    .favorite-btn {
        position: absolute;
        top: 12px;
        right: 12px;
        z-index: 2;
        width: 38px;
        height: 38px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border-radius: 50%;
        border: 1px solid var(--border);
        background-color: rgba(255, 255, 255, 0.95);
        color: var(--muted);
        cursor: pointer;
        transition: color 0.15s ease, border-color 0.15s ease;
    }

    .favorite-btn:hover {
        color: var(--favorite);
        border-color: var(--favorite);
    }

    .favorite-btn.active {
        color: var(--favorite);
        border-color: var(--favorite);
    }

    .favorite-btn:disabled {
        opacity: 0.6;
        cursor: default;
    }

    .favorite-btn svg {
        width: 20px;
        height: 20px;
    }

    .favorite-btn svg path {
        fill: transparent;
        stroke: currentColor;
        stroke-width: 1.8;
        stroke-linejoin: round;
        transition: fill 0.15s ease;
    }

    .favorite-btn.active svg path {
        fill: currentColor;
    }

    .body {
        display: flex;
        flex-direction: column;
        gap: 12px;
        flex: 1;
        padding: 16px 18px 18px;
    }

    h3 {
        font-size: 16px;
        font-weight: 600;
        line-height: 1.35;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
        min-height: 2.7em;
    }

    .rating-row {
        display: flex;
        align-items: center;
        gap: 6px;
        margin-top: -4px;
        font-size: 13px;
        line-height: 1;
    }

    .rating-value {
        font-weight: 600;
    }

    .rating-count {
        color: var(--muted);
    }

    .price-row {
        display: flex;
        align-items: baseline;
        gap: 10px;
        margin-top: auto;
    }

    .price {
        font-size: 20px;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        letter-spacing: -0.01em;
    }

    .old-price {
        font-size: 14px;
        color: var(--muted);
    }

    .actions {
        display: flex;
        gap: 8px;
        margin-top: 4px;
    }

    .btn-basket,
    .btn-open-card {
        flex: 1 1 0;
        min-width: 0;
        height: 42px;
        padding: 0 10px;
        border-radius: 12px;
        font-size: 14px;
        font-weight: 600;
        white-space: nowrap;
        cursor: pointer;
        transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
    }

    .btn-basket {
        border: 1px solid var(--accent);
        background-color: var(--accent);
        color: #fff;
    }

    .btn-basket:hover:not(:disabled) {
        border-color: var(--accent-hover);
        background-color: var(--accent-hover);
    }

    .btn-basket.in-basket {
        border-color: rgba(14, 92, 68, 0.25);
        background-color: var(--accent-tint);
        color: var(--accent);
    }

    .btn-basket.in-basket:hover:not(:disabled) {
        border-color: var(--accent);
        background-color: #d6e9e1;
    }

    .btn-basket:disabled {
        opacity: 0.6;
        cursor: default;
    }

    .btn-open-card {
        border: 1px solid var(--border-strong);
        background-color: var(--surface);
        color: var(--ink);
    }

    .btn-open-card:hover {
        border-color: var(--ink);
        background-color: var(--surface-muted);
    }
`
