import styled from "styled-components"
import { useState } from "react"
import { useDispatch, useSelector } from "react-redux"
import { useNavigate } from "react-router"
import { Loader } from "../Loader/Loader"
import { RatingStars } from "../RatingStars/RatingStars"
import { deleteAdminData } from "../../api"
import { actionAdminData, actionGlobalError } from "../../actions"
import { selectorAdminData } from "../../selectors"

const formatDate = (value) => new Date(value).toLocaleDateString("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
})

const AdminReviewsContainer = ({ className }) => {
    const dispatch = useDispatch()
    const navigate = useNavigate()
    const reviews = useSelector(selectorAdminData)

    const [deletingId, setDeletingId] = useState(null)

    const handleDelete = (review) => {
        if (deletingId) return
        setDeletingId(review._id)

        deleteAdminData("reviews", review._id)
            .then(loaded => {
                const { error, data } = loaded
                if (error) {
                    dispatch(actionGlobalError(error))
                    navigate("/errors")
                    return
                }
                dispatch(actionAdminData(data))
            })
            .catch(() => {
                dispatch(actionGlobalError("Не удалось удалить отзыв"))
                navigate("/errors")
            })
            .finally(() => setDeletingId(null))
    }

    if (!Array.isArray(reviews)) {
        return <Loader />
    }

    return (
        <div className={className}>
            <div className="section-head">
                <h2>Отзывы</h2>
            </div>

            {reviews.length === 0 ? (
                <div className="empty"><p>Отзывов пока нет</p></div>
            ) : (
                <div className="review-rows">
                    {reviews.map(review => (
                        <article className="review-row" key={review._id}>
                            <div className="review-top">
                                <p className="review-product">{review.product_title || "Товар удалён"}</p>
                                <RatingStars rating={review.rating} size={14} />
                                <p className="review-author">{review.author_name}</p>
                                <p className="review-date">{formatDate(review.createdAt)}</p>
                                <button
                                    type="button"
                                    className="delete-btn"
                                    onClick={() => handleDelete(review)}
                                    disabled={deletingId === review._id}
                                    aria-label={`Удалить отзыв: ${review.author_name}`}
                                >
                                    {deletingId === review._id ? "Удаляем…" : "Удалить"}
                                </button>
                            </div>
                            {review.text && <p className="review-text">{review.text}</p>}
                            {Array.isArray(review.photos) && review.photos.length > 0 && (
                                <div className="admin-review-photos">
                                    {review.photos.map((photo, index) => (
                                        <a key={`${photo}-${index}`} href={photo} target="_blank" rel="noreferrer">
                                            <img
                                                src={photo}
                                                alt={`Фото ${index + 1} из отзыва: ${review.author_name}`}
                                                loading="lazy"
                                            />
                                        </a>
                                    ))}
                                </div>
                            )}
                        </article>
                    ))}
                </div>
            )}
        </div>
    )
}

export const AdminReviews = styled(AdminReviewsContainer)`
    display: flex;
    flex-direction: column;
    gap: 16px;

    .section-head h2 {
        font-size: 22px;
        font-weight: 700;
        letter-spacing: -0.01em;
    }

    .empty {
        padding: 28px 20px;
        text-align: center;
        background-color: var(--surface);
        border: 1px dashed var(--border-strong);
        border-radius: var(--radius-lg);
        color: var(--muted);
    }

    .review-rows {
        display: flex;
        flex-direction: column;
        padding: 4px 20px;
        background-color: var(--surface);
        border: 1px solid var(--border);
        border-radius: var(--radius-lg);
    }

    .review-row {
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding: 14px 0;
        border-bottom: 1px solid var(--border);
    }

    .review-row:last-child {
        border-bottom: 0;
    }

    .review-top {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 6px 14px;
    }

    .review-product {
        margin-right: auto;
        font-size: 14px;
        font-weight: 600;
    }

    .review-author,
    .review-date {
        font-size: 13px;
        color: var(--muted);
    }

    .delete-btn {
        padding: 6px 10px;
        border-radius: 10px;
        font-size: 13px;
        font-weight: 500;
        color: var(--muted);
        cursor: pointer;
        transition: background-color 0.15s ease, color 0.15s ease;
    }

    .delete-btn:hover:not(:disabled) {
        background-color: var(--danger-tint);
        color: var(--danger);
    }

    .delete-btn:disabled {
        opacity: 0.5;
        cursor: default;
    }

    .review-text {
        font-size: 14px;
        line-height: 1.5;
    }

    .admin-review-photos {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin-top: 2px;
    }

    .admin-review-photos a {
        width: 64px;
        height: 64px;
        border: 1px solid var(--border);
        border-radius: 10px;
        overflow: hidden;
        background-color: var(--surface-muted);
        transition: border-color 0.15s ease;
    }

    .admin-review-photos a:hover {
        border-color: var(--accent);
    }

    .admin-review-photos img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
    }

    @media (max-width: 640px) {
        .review-rows {
            padding: 4px 14px;
        }
    }
`
