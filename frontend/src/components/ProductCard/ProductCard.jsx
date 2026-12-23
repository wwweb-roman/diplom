import styled from "styled-components"
import { useState } from "react"
import { useNavigate } from "react-router"
import { useDispatch, useSelector } from "react-redux"
import { actionProduct, actionGlobalError, actionUser, actionFavorites } from "../../actions"
import { selectorUser, selectorFavorites } from "../../selectors"
import { postFavorite, deleteFavorite } from "../../api"
import { discountCalculation, formatPrice } from "../../utils"
import { RatingStars } from "../RatingStars/RatingStars"
import { ProductBadges } from "../ProductBadges/ProductBadges"
import HeartSVG from "../../assets/svg/heart.svg?react"

const ProductCardContainer = ({ className, product }) => {

    const { _id, title, price, image_url, discount, rating_average = 0, rating_count = 0, badges = [] } = product

    const navigate = useNavigate()
    const dispatch = useDispatch()
    const user = useSelector(selectorUser)
    const favorites = useSelector(selectorFavorites)

    const [favoritePending, setFavoritePending] = useState(false)

    const finalPrice = discountCalculation(price, discount)
    const isFavorite = favorites.includes(_id)

    const handleClickProduct = () => {
        dispatch(actionProduct(product))
        navigate(`/product/${_id}`)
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
                <img className="image" src={image_url} alt={title} loading="lazy" />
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
                <button type="button" className="btn-open-card" onClick={handleClickProduct}>Подробнее</button>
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
    }

    .image {
        width: 100%;
        height: 100%;
        object-fit: contain;
        padding: 12px;
    }

    .media-badges {
        position: absolute;
        top: 12px;
        left: 12px;
        max-width: calc(100% - 68px);
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 6px;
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

    .btn-open-card {
        width: 100%;
        height: 42px;
        margin-top: 4px;
        border-radius: 12px;
        background-color: var(--accent);
        color: #fff;
        font-size: 15px;
        font-weight: 600;
        cursor: pointer;
        transition: background-color 0.15s ease;
    }

    .btn-open-card:hover {
        background-color: var(--accent-hover);
    }
`
