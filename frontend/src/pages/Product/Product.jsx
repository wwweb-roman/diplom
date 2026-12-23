import styled from "styled-components"
import { Loader, Search, SectionPathToProduct, RatingStars, ProductBadges, RelatedProducts, ReviewPhotos, ReviewPhotoPicker, RecentlyViewed } from "../../components"
import { useSelector, useDispatch } from "react-redux"
import { selectorBasket, selectorProduct, selectorUser, selectorFavorites } from "../../selectors"
import { useEffect, useRef, useState } from "react"
import {
    getProduct,
    postProductOnBasket,
    deleteProductOnBasket,
    getBasket,
    getProductReviews,
    postProductReview,
    putProductReview,
    deleteProductReview,
    postReviewHelpful,
    postFavorite,
    deleteFavorite
} from "../../api"
import { useParams, useNavigate } from "react-router"
import { actionProduct, actionGlobalError, actionBasket, actionUser, actionFavorites, actionToast } from "../../actions"
import { useFetchData } from "../../hooks"
import { compressImageFile, discountCalculation, formatPrice, saveRecentlyViewedProduct } from "../../utils"
import HeartSVG from "../../assets/svg/heart.svg?react"

const pluralizeReviews = (count) => {
    const mod10 = count % 10
    const mod100 = count % 100
    if (mod10 === 1 && mod100 !== 11) return "отзыв"
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "отзыва"
    return "отзывов"
}

const formatReviewDate = (value) => new Date(value).toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "long",
    year: "numeric"
})

// Освобождает blob-ссылки предпросмотра выбранных, но ещё не отправленных фото
const revokePhotoPreviews = (photos = []) => {
    if (typeof URL === "undefined" || typeof URL.revokeObjectURL !== "function") return
    photos.forEach((photo) => {
        if (photo?.preview) URL.revokeObjectURL(photo.preview)
    })
}

const ProductContainer = ({ className }) => {
    const navigate = useNavigate()
    const dispatch = useDispatch()

    const { id } = useParams()
    const user = useSelector(selectorUser)
    const basket = useSelector(selectorBasket)
    const product = useSelector(selectorProduct)
    const favorites = useSelector(selectorFavorites)
    const { fetchData, isLoading } = useFetchData()
    const requestedId = useRef(null)

    const [favoritePending, setFavoritePending] = useState(false)
    const [reviewsState, setReviewsState] = useState({ productId: null, data: null, error: "" })
    const [reviewDraft, setReviewDraft] = useState(null)
    const [reviewError, setReviewError] = useState("")
    const [reviewNotice, setReviewNotice] = useState("")
    const [reviewSubmitting, setReviewSubmitting] = useState(false)
    const [reviewDeletingId, setReviewDeletingId] = useState(null)
    const [newReviewPhotos, setNewReviewPhotos] = useState([])
    const [removedReviewPhotos, setRemovedReviewPhotos] = useState([])
    const [photoOnly, setPhotoOnly] = useState(false)
    const [helpfulPendingId, setHelpfulPendingId] = useState(null)
    const newReviewPhotosRef = useRef([])

    useEffect(() => {
        newReviewPhotosRef.current = newReviewPhotos
    }, [newReviewPhotos])

    // При уходе со страницы не оставляем неосвобождённые blob-ссылки превью
    useEffect(() => {
        return () => revokePhotoPreviews(newReviewPhotosRef.current)
    }, [])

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

    // Запоминаем просмотренный товар для блока «Вы смотрели» на главной и в карточках
    useEffect(() => {
        if (product?._id !== undefined && product?._id !== null) {
            saveRecentlyViewedProduct(product)
        }
    }, [product])

    useEffect(() => {
        let cancelled = false

        getProductReviews(id)
            .then((result) => {
                if (cancelled) return
                revokePhotoPreviews(newReviewPhotosRef.current)
                setNewReviewPhotos([])
                setRemovedReviewPhotos([])
                setPhotoOnly(false)
                setHelpfulPendingId(null)
                setReviewDraft(null)
                setReviewError("")
                setReviewNotice("")
                if (result.error) {
                    setReviewsState({ productId: String(id), data: null, error: result.error })
                } else {
                    setReviewsState({ productId: String(id), data: result.data, error: "" })
                }
            })
            .catch(() => {
                if (!cancelled) setReviewsState({ productId: String(id), data: null, error: "Не удалось загрузить отзывы" })
            })

        return () => {
            cancelled = true
        }
    }, [id])

    const isReviewsForCurrent = reviewsState.productId === String(id)
    const reviewsData = isReviewsForCurrent ? reviewsState.data : null
    const reviewsLoading = !isReviewsForCurrent
    const reviewsLoadError = isReviewsForCurrent ? reviewsState.error : ""

    const ownReview = user && reviewsData
        ? reviewsData.reviews.find((review) => review.user === user._id)
        : null
    const isAdmin = user && String(user.role) === "0"
    const ratingValue = reviewDraft ? reviewDraft.rating : (ownReview ? ownReview.rating : 5)
    const textValue = reviewDraft ? reviewDraft.text : (ownReview ? ownReview.text : "")
    const ownPhotos = Array.isArray(ownReview?.photos) ? ownReview.photos : []
    const keptOwnPhotos = ownPhotos.filter((photo) => !removedReviewPhotos.includes(photo))

    const allReviews = reviewsData?.reviews || []
    const photoReviewsCount = allReviews.filter((review) => Array.isArray(review.photos) && review.photos.length > 0).length
    const visibleReviews = photoOnly
        ? allReviews.filter((review) => Array.isArray(review.photos) && review.photos.length > 0)
        : allReviews

    const handleToggleHelpful = async (review) => {
        if (!user) {
            navigate("/login")
            return
        }
        if (!review?._id || helpfulPendingId) return

        setHelpfulPendingId(review._id)
        setReviewError("")
        setReviewNotice("")
        try {
            const result = await postReviewHelpful(id, review._id)
            if (result.status === 401) {
                localStorage.removeItem("user")
                dispatch(actionUser(null))
                navigate("/login")
                return
            }
            if (result.error) {
                setReviewError(result.error)
                return
            }
            setReviewsState({ productId: String(id), data: result.data, error: "" })
            const updated = (result.data.reviews || []).find((item) => item._id === review._id)
            dispatch(actionToast({
                message: updated?.helpful_by_me ? "Спасибо! Отметка «Полезно» учтена" : "Отметка «Полезно» снята",
                type: "info"
            }))
        } catch {
            setReviewError("Не удалось обновить отметку полезности. Попробуйте позже")
        } finally {
            setHelpfulPendingId(null)
        }
    }

    const handleAddReviewPhotos = (files) => {
        const added = files.map((file) => ({
            file,
            preview: typeof URL !== "undefined" && typeof URL.createObjectURL === "function"
                ? URL.createObjectURL(file)
                : ""
        }))
        setNewReviewPhotos((previous) => [...previous, ...added])
        setReviewError("")
        setReviewNotice("")
    }

    const handleRemoveExistingReviewPhoto = (url) => {
        setRemovedReviewPhotos((previous) => (previous.includes(url) ? previous : [...previous, url]))
        setReviewError("")
        setReviewNotice("")
    }

    const handleRemoveNewReviewPhoto = (index) => {
        const target = newReviewPhotos[index]
        if (target) revokePhotoPreviews([target])
        setNewReviewPhotos((previous) => previous.filter((_, itemIndex) => itemIndex !== index))
        setReviewError("")
        setReviewNotice("")
        dispatch(actionToast({ message: "Фото удалено", type: "info" }))
    }

    const clearNewReviewPhotos = () => {
        revokePhotoPreviews(newReviewPhotos)
        setNewReviewPhotos([])
        setRemovedReviewPhotos([])
    }

    const handleReviewSubmit = async (event) => {
        event.preventDefault()
        if (!user || reviewSubmitting) return

        setReviewSubmitting(true)
        setReviewError("")
        setReviewNotice("")

        try {
            const payload = { rating: ratingValue, text: textValue.trim() }
            if (ownReview) {
                payload.keep_photos = keptOwnPhotos
            }
            // Большие фото сжимаем на клиенте до отправки (при ошибке останется исходный файл)
            const photoFiles = []
            for (const photo of newReviewPhotos) {
                photoFiles.push(await compressImageFile(photo.file))
            }
            const result = ownReview
                ? await putProductReview(id, payload, photoFiles)
                : await postProductReview(id, payload, photoFiles)

            if (result.status === 401) {
                localStorage.removeItem("user")
                dispatch(actionUser(null))
                navigate("/login")
                return
            }

            if (result.error) {
                setReviewError(result.error)
                return
            }

            const hadRemovedPhotos = removedReviewPhotos.length > 0
            clearNewReviewPhotos()
            setReviewsState({ productId: String(id), data: result.data, error: "" })
            setReviewDraft(null)
            setReviewNotice(ownReview ? "Отзыв обновлён" : "Спасибо! Отзыв опубликован")
            dispatch(actionToast({
                message: ownReview ? "Отзыв обновлён" : "Отзыв опубликован",
                type: "success"
            }))
            if (hadRemovedPhotos) {
                dispatch(actionToast({ message: "Фото удалено из отзыва", type: "info" }))
            }
        } catch {
            setReviewError("Не удалось сохранить отзыв. Попробуйте позже")
        } finally {
            setReviewSubmitting(false)
        }
    }

    const handleReviewDelete = async (reviewId) => {
        if (reviewDeletingId) return

        setReviewDeletingId(reviewId)
        setReviewError("")
        setReviewNotice("")

        try {
            const result = await deleteProductReview(id, reviewId)

            if (result.status === 401) {
                localStorage.removeItem("user")
                dispatch(actionUser(null))
                navigate("/login")
                return
            }

            if (result.error) {
                setReviewError(result.error)
                return
            }

            clearNewReviewPhotos()
            setReviewsState({ productId: String(id), data: result.data, error: "" })
            setReviewDraft(null)
            setReviewNotice("Отзыв удалён")
            dispatch(actionToast({ message: "Отзыв удалён", type: "info" }))
        } catch {
            setReviewError("Не удалось удалить отзыв. Попробуйте позже")
        } finally {
            setReviewDeletingId(null)
        }
    }

    const handleToggleFavorite = async () => {
        if (!user) {
            navigate("/login")
            return
        }
        if (favoritePending || !product?._id) return

        setFavoritePending(true)
        try {
            const result = favorites.includes(product._id)
                ? await deleteFavorite(product._id)
                : await postFavorite(product._id)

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
                message: isFavorite ? "Товар удалён из избранного" : "Товар добавлен в избранное",
                type: isFavorite ? "info" : "success"
            }))
        } catch {
            dispatch(actionGlobalError("Не удалось обновить избранное"))
            navigate("/errors")
        } finally {
            setFavoritePending(false)
        }
    }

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
    const isFavorite = favorites.includes(_id)
    const reviewAverage = reviewsData ? Number(reviewsData.average) : Number(product.rating_average || 0)
    const reviewCount = reviewsData ? reviewsData.count : (product.rating_count || 0)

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
                    <ProductBadges badges={product.badges} className="product-badges" />
                    <h1>{title}</h1>

                    <div className="rating-row">
                        <RatingStars rating={reviewAverage} size={16} />
                        {reviewCount > 0 ? (
                            <>
                                <span className="rating-value">{reviewAverage.toFixed(1)}</span>
                                <a className="rating-link" href="#reviews">
                                    {reviewCount} {pluralizeReviews(reviewCount)}
                                </a>
                            </>
                        ) : (
                            <span className="rating-empty">Пока нет отзывов</span>
                        )}
                    </div>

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

                        <button
                            type="button"
                            className={isFavorite ? "fav-btn active" : "fav-btn"}
                            onClick={handleToggleFavorite}
                            disabled={favoritePending}
                            aria-pressed={isFavorite}
                        >
                            <HeartSVG aria-hidden="true" />
                            <span>{isFavorite ? "В избранном" : "В избранное"}</span>
                        </button>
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

            <RelatedProducts productId={_id} />

            <RecentlyViewed excludeId={_id} />

            <section className="reviews" id="reviews" aria-labelledby="reviews-title">
                <div className="reviews-head">
                    <h2 id="reviews-title">Отзывы</h2>
                    <div className="reviews-head-tools">
                        {reviewCount > 0 && (
                            <div className="reviews-summary">
                                <RatingStars rating={reviewAverage} size={18} />
                                <span className="reviews-average">{reviewAverage.toFixed(1)}</span>
                                <span>на основе {reviewCount} {pluralizeReviews(reviewCount)}</span>
                            </div>
                        )}
                        {!reviewsLoading && !reviewsLoadError && allReviews.length > 0 && (
                            <button
                                type="button"
                                className={photoOnly ? "photos-only-btn active" : "photos-only-btn"}
                                onClick={() => setPhotoOnly((value) => !value)}
                                aria-pressed={photoOnly}
                            >
                                Только с фото
                                <span className="photos-only-count">{photoReviewsCount}</span>
                            </button>
                        )}
                    </div>
                </div>

                <div className="reviews-layout">
                    <div className="reviews-list">
                        {reviewsLoading ? (
                            <p className="reviews-note">Загружаем отзывы…</p>
                        ) : reviewsLoadError ? (
                            <p className="reviews-note error" role="alert">{reviewsLoadError}</p>
                        ) : allReviews.length === 0 ? (
                            <p className="reviews-note">Пока нет отзывов. Купите товар и поделитесь впечатлением первым.</p>
                        ) : visibleReviews.length === 0 ? (
                            <p className="reviews-note">Пока нет отзывов с фото. Снимите фильтр, чтобы увидеть все отзывы.</p>
                        ) : visibleReviews.map((review) => (
                            <article className="review" key={review._id}>
                                <div className="review-head">
                                    <span className="review-avatar" aria-hidden="true">
                                        {review.author_name.trim().charAt(0).toUpperCase()}
                                    </span>
                                    <div>
                                        <p className="review-author">
                                            {review.author_name}
                                            {user && review.user === user._id && <span className="review-own">Ваш отзыв</span>}
                                        </p>
                                        <p className="review-date">{formatReviewDate(review.createdAt)}</p>
                                    </div>
                                    <div className="review-rating">
                                        <RatingStars rating={review.rating} size={14} />
                                    </div>
                                    {user && (review.user === user._id || isAdmin) && (
                                        <button
                                            type="button"
                                            className="review-delete"
                                            onClick={() => handleReviewDelete(review._id)}
                                            disabled={reviewDeletingId === review._id}
                                        >
                                            {reviewDeletingId === review._id ? "Удаляем…" : "Удалить"}
                                        </button>
                                    )}
                                </div>
                                {review.text && <p className="review-text">{review.text}</p>}
                                <ReviewPhotos photos={review.photos} author={review.author_name} />
                                {review.admin_reply && (
                                    <div className="review-reply">
                                        <p className="review-reply-label">Ответ магазина</p>
                                        <p className="review-reply-text">{review.admin_reply}</p>
                                        {review.admin_reply_at && (
                                            <p className="review-reply-date">{formatReviewDate(review.admin_reply_at)}</p>
                                        )}
                                    </div>
                                )}
                                <div className="review-actions">
                                    <button
                                        type="button"
                                        className={review.helpful_by_me ? "helpful-btn active" : "helpful-btn"}
                                        onClick={() => handleToggleHelpful(review)}
                                        disabled={helpfulPendingId === review._id || (user && review.user === user._id)}
                                        aria-pressed={Boolean(review.helpful_by_me)}
                                        title={user && review.user === user._id ? "Нельзя отметить свой отзыв полезным" : "Отметить отзыв полезным"}
                                    >
                                        <span aria-hidden="true">👍</span>
                                        <span>Полезно</span>
                                        {review.helpful_count > 0 && <span className="helpful-count">{review.helpful_count}</span>}
                                    </button>
                                </div>
                            </article>
                        ))}
                    </div>

                    <aside className="review-form-card">
                        {user ? (
                            <form className="review-form" onSubmit={handleReviewSubmit} noValidate>
                                <h3>{ownReview ? "Ваш отзыв" : "Оставить отзыв"}</h3>

                                <div className="rating-picker" role="group" aria-label="Оценка товара">
                                    {[1, 2, 3, 4, 5].map((value) => (
                                        <button
                                            key={value}
                                            type="button"
                                            className={value <= ratingValue ? "star active" : "star"}
                                            onClick={() => setReviewDraft((draft) => ({
                                                rating: value,
                                                text: draft ? draft.text : (ownReview ? ownReview.text : "")
                                            }))}
                                            aria-label={`Оценка ${value} из 5`}
                                            aria-pressed={value === ratingValue}
                                        >
                                            ★
                                        </button>
                                    ))}
                                </div>

                                <label htmlFor="review-text" className="review-label">Комментарий</label>
                                <textarea
                                    id="review-text"
                                    rows={4}
                                    maxLength={1000}
                                    placeholder="Что понравилось, что можно улучшить"
                                    value={textValue}
                                    onChange={(event) => setReviewDraft((draft) => ({
                                        rating: draft ? draft.rating : (ownReview ? ownReview.rating : 5),
                                        text: event.target.value
                                    }))}
                                />

                                <ReviewPhotoPicker
                                    existingPhotos={ownReview ? keptOwnPhotos : []}
                                    newPhotos={newReviewPhotos}
                                    maxPhotos={4}
                                    onAddFiles={handleAddReviewPhotos}
                                    onRemoveExisting={handleRemoveExistingReviewPhoto}
                                    onRemoveNew={handleRemoveNewReviewPhoto}
                                    disabled={reviewSubmitting}
                                />

                                {reviewError && <p className="review-error" role="alert">{reviewError}</p>}
                                {reviewNotice && <p className="review-notice" role="status">{reviewNotice}</p>}

                                <button type="submit" className="review-submit" disabled={reviewSubmitting}>
                                    {reviewSubmitting ? "Сохраняем…" : ownReview ? "Сохранить отзыв" : "Опубликовать отзыв"}
                                </button>

                                {!ownReview && (
                                    <p className="review-hint">Отзыв можно оставить после покупки этого товара.</p>
                                )}
                            </form>
                        ) : (
                            <div className="review-login">
                                <h3>Оставить отзыв</h3>
                                <p>Войдите в аккаунт, чтобы оценить товар и поделиться впечатлениями.</p>
                                <button type="button" className="primary-btn" onClick={() => navigate("/login")}>Войти</button>
                            </div>
                        )}
                    </aside>
                </div>
            </section>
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

    /* Стили основной карточки товара ограничены .product, чтобы не перебивать ProductCard в блоках рекомендаций */
    .product .media {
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

    .product .image {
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

    .product .rating-row {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 8px;
        font-size: 14px;
    }

    .product .rating-value {
        font-weight: 600;
    }

    .rating-link {
        color: var(--accent);
        font-weight: 500;
    }

    .rating-link:hover {
        text-decoration: underline;
    }

    .rating-empty {
        color: var(--muted);
    }

    .price-block {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 12px;
    }

    .product .price {
        font-size: 34px;
        font-weight: 800;
        letter-spacing: -0.02em;
        font-variant-numeric: tabular-nums;
    }

    .product .old-price {
        font-size: 18px;
        color: var(--muted);
    }

    .product .discount {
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

    .product .actions {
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

    .fav-btn {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        height: 48px;
        padding: 0 18px;
        border-radius: var(--radius-md);
        border: 1px solid var(--border-strong);
        background-color: var(--surface);
        color: var(--ink);
        font-size: 15px;
        font-weight: 600;
        cursor: pointer;
        transition: color 0.15s ease, border-color 0.15s ease, background-color 0.15s ease;
    }

    .fav-btn:hover {
        border-color: var(--favorite);
        color: var(--favorite);
    }

    .fav-btn svg {
        width: 20px;
        height: 20px;
    }

    .fav-btn svg path {
        fill: transparent;
        stroke: currentColor;
        stroke-width: 1.8;
        stroke-linejoin: round;
        transition: fill 0.15s ease;
    }

    .fav-btn.active {
        color: var(--favorite);
        border-color: var(--favorite);
        background-color: #fff5f6;
    }

    .fav-btn.active svg path {
        fill: currentColor;
    }

    .fav-btn:disabled {
        opacity: 0.6;
        cursor: default;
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

    .reviews {
        display: flex;
        flex-direction: column;
        gap: 16px;
        margin-top: 8px;
        padding-top: 24px;
        border-top: 1px solid var(--border);
    }

    .reviews-head {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 12px 20px;
    }

    .reviews-head h2 {
        font-size: 24px;
        font-weight: 800;
        letter-spacing: -0.015em;
    }

    .reviews-head-tools {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 10px 16px;
        margin-left: auto;
    }

    .reviews-summary {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 8px;
        font-size: 14px;
        color: var(--muted);
    }

    .photos-only-btn {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        height: 34px;
        padding: 0 12px;
        border: 1px solid var(--border-strong);
        border-radius: 999px;
        background-color: var(--surface);
        color: var(--ink);
        font-size: 13px;
        font-weight: 500;
        white-space: nowrap;
        cursor: pointer;
        transition: border-color 0.15s ease, background-color 0.15s ease, color 0.15s ease;
    }

    .photos-only-btn:hover {
        border-color: var(--ink);
    }

    .photos-only-btn.active {
        background-color: var(--accent);
        border-color: var(--accent);
        color: #fff;
        font-weight: 600;
    }

    .photos-only-count {
        min-width: 20px;
        height: 20px;
        padding: 0 6px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border-radius: 999px;
        background-color: var(--surface-muted);
        color: var(--muted);
        font-size: 12px;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
    }

    .photos-only-btn.active .photos-only-count {
        background-color: rgba(255, 255, 255, 0.22);
        color: #fff;
    }

    .reviews-average {
        font-size: 16px;
        font-weight: 700;
        color: var(--ink);
    }

    .reviews-layout {
        display: grid;
        grid-template-columns: minmax(0, 1fr) 340px;
        gap: 24px;
        align-items: start;
    }

    .reviews-list {
        display: flex;
        flex-direction: column;
        gap: 12px;
    }

    .reviews-note {
        padding: 20px;
        font-size: 15px;
        color: var(--muted);
        background-color: var(--surface);
        border: 1px dashed var(--border-strong);
        border-radius: var(--radius-lg);
    }

    .reviews-note.error {
        background-color: var(--danger-tint);
        border-color: transparent;
        color: var(--danger);
    }

    .review {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 16px 18px;
        background-color: var(--surface);
        border: 1px solid var(--border);
        border-radius: var(--radius-lg);
    }

    .review-head {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 10px;
    }

    .review-avatar {
        width: 34px;
        height: 34px;
        flex-shrink: 0;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border-radius: 50%;
        background-color: var(--accent-tint);
        color: var(--accent);
        font-size: 14px;
        font-weight: 700;
    }

    .review-author {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 14px;
        font-weight: 600;
    }

    .review-own {
        padding: 2px 8px;
        border-radius: 999px;
        background-color: var(--accent-tint);
        color: var(--accent);
        font-size: 11px;
        font-weight: 600;
    }

    .review-date {
        font-size: 12px;
        color: var(--muted);
    }

    .review-rating {
        margin-left: auto;
    }

    .review-delete {
        padding: 4px 8px;
        border-radius: 8px;
        font-size: 13px;
        font-weight: 500;
        color: var(--muted);
        cursor: pointer;
        transition: background-color 0.15s ease, color 0.15s ease;
    }

    .review-delete:hover:not(:disabled) {
        background-color: var(--danger-tint);
        color: var(--danger);
    }

    .review-delete:disabled {
        opacity: 0.5;
        cursor: default;
    }

    .review-text {
        font-size: 14px;
        line-height: 1.55;
    }

    .review-reply {
        display: flex;
        flex-direction: column;
        gap: 4px;
        margin-top: 4px;
        padding: 10px 12px;
        border-left: 3px solid var(--accent);
        border-radius: 0 10px 10px 0;
        background-color: var(--accent-tint);
    }

    .review-reply-label {
        font-size: 12px;
        font-weight: 700;
        color: var(--accent);
    }

    .review-reply-text {
        font-size: 14px;
        line-height: 1.5;
    }

    .review-reply-date {
        font-size: 12px;
        color: var(--muted);
    }

    .review-actions {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-top: 2px;
    }

    .helpful-btn {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        height: 34px;
        padding: 0 12px;
        border: 1px solid var(--border);
        border-radius: 999px;
        background-color: var(--surface);
        color: var(--muted);
        font-size: 13px;
        font-weight: 500;
        cursor: pointer;
        transition: border-color 0.15s ease, background-color 0.15s ease, color 0.15s ease;
    }

    .helpful-btn:hover:not(:disabled) {
        border-color: var(--accent);
        background-color: var(--surface-muted);
        color: var(--accent);
    }

    .helpful-btn.active {
        border-color: var(--accent);
        background-color: var(--accent-tint);
        color: var(--accent);
        font-weight: 600;
    }

    .helpful-btn:disabled {
        opacity: 0.55;
        cursor: default;
    }

    .helpful-count {
        min-width: 20px;
        padding: 1px 6px;
        border-radius: 999px;
        background-color: rgba(14, 92, 68, 0.12);
        font-size: 12px;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
    }

    .review-form-card {
        padding: 20px;
        background-color: var(--surface);
        border: 1px solid var(--border);
        border-radius: var(--radius-lg);
    }

    .review-form,
    .review-login {
        display: flex;
        flex-direction: column;
        gap: 12px;
    }

    .review-form h3,
    .review-login h3 {
        font-size: 16px;
        font-weight: 700;
    }

    .review-login p {
        font-size: 14px;
        line-height: 1.5;
        color: var(--muted);
    }

    .rating-picker {
        display: flex;
        gap: 2px;
    }

    .star {
        padding: 0 1px;
        font-family: Arial, sans-serif;
        font-size: 30px;
        line-height: 1;
        color: #d5ddd7;
        cursor: pointer;
        transition: color 0.12s ease, transform 0.12s ease;
    }

    .star:hover {
        transform: scale(1.08);
    }

    .star.active {
        color: var(--star);
    }

    .review-label {
        font-size: 13px;
        font-weight: 600;
    }

    .review-form textarea {
        width: 100%;
        min-height: 96px;
        padding: 10px 12px;
        border: 1px solid var(--border-strong);
        border-radius: var(--radius-sm);
        background-color: #fff;
        font-size: 14px;
        line-height: 1.5;
        color: var(--ink);
        resize: vertical;
        transition: border-color 0.15s ease, box-shadow 0.15s ease;
    }

    .review-form textarea::placeholder {
        color: var(--muted);
        opacity: 0.75;
    }

    .review-form textarea:focus {
        outline: 0;
        border-color: var(--accent);
        box-shadow: 0 0 0 3px rgba(14, 92, 68, 0.14);
    }

    .review-error {
        padding: 10px 12px;
        border-radius: var(--radius-sm);
        background-color: var(--danger-tint);
        color: var(--danger);
        font-size: 13px;
        line-height: 1.4;
    }

    .review-notice {
        padding: 10px 12px;
        border-radius: var(--radius-sm);
        background-color: var(--accent-tint);
        color: var(--accent);
        font-size: 13px;
        font-weight: 500;
        line-height: 1.4;
    }

    .review-submit,
    .review-login .primary-btn {
        height: 44px;
        border-radius: 12px;
        background-color: var(--accent);
        color: #fff;
        font-size: 14px;
        font-weight: 600;
        cursor: pointer;
        transition: background-color 0.15s ease;
    }

    .review-submit:hover:not(:disabled),
    .review-login .primary-btn:hover {
        background-color: var(--accent-hover);
    }

    .review-submit:disabled {
        opacity: 0.5;
        cursor: default;
    }

    .review-hint {
        font-size: 12px;
        line-height: 1.45;
        color: var(--muted);
    }

    @media (max-width: 960px) {
        .reviews-layout {
            grid-template-columns: 1fr;
        }
    }

    @media (max-width: 860px) {
        .product {
            grid-template-columns: 1fr;
            gap: 20px;
        }

        .product .media {
            position: static;
        }

        h1 {
            font-size: 24px;
        }

        .product .price {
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

        .review-form-card {
            padding: 16px;
        }

        .review-rating {
            margin-left: 44px;
            flex-basis: 100%;
        }

        .product .actions {
            flex-direction: column;
            align-items: stretch;
            gap: 10px;
        }

        .product .actions .btn,
        .product .actions .fav-btn {
            width: 100%;
            justify-content: center;
        }

        .product .actions .link-btn {
            padding: 4px 0;
            text-align: center;
        }
    }
`
