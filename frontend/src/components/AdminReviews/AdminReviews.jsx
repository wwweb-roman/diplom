import styled from "styled-components"
import { useState } from "react"
import { useDispatch, useSelector } from "react-redux"
import { useNavigate } from "react-router"
import { Loader } from "../Loader/Loader"
import { RatingStars } from "../RatingStars/RatingStars"
import { deleteAdminData, putAdminData } from "../../api"
import { actionAdminData, actionGlobalError, actionUser } from "../../actions"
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
    const [editingReplyId, setEditingReplyId] = useState(null)
    const [replyDraft, setReplyDraft] = useState("")
    const [savingReplyId, setSavingReplyId] = useState(null)
    const [replyError, setReplyError] = useState("")

    const startEditReply = (review) => {
        setEditingReplyId(review._id)
        setReplyDraft(review.admin_reply || "")
        setReplyError("")
    }

    const cancelEditReply = () => {
        if (savingReplyId) return
        setEditingReplyId(null)
        setReplyDraft("")
        setReplyError("")
    }

    const handleReplySubmit = async (event, review) => {
        event.preventDefault()
        if (savingReplyId) return

        setSavingReplyId(review._id)
        setReplyError("")
        try {
            const loaded = await putAdminData("reviews", {
                _id: review._id,
                admin_reply: replyDraft.trim()
            })
            if (loaded.error) {
                setReplyError(loaded.error)
                return
            }
            dispatch(actionAdminData(loaded.data))
            setEditingReplyId(null)
            setReplyDraft("")
        } catch {
            setReplyError("Не удалось сохранить ответ. Попробуйте позже")
        } finally {
            setSavingReplyId(null)
        }
    }

    const handleDelete = (review) => {
        if (deletingId) return
        setDeletingId(review._id)

        deleteAdminData("reviews", review._id)
            .then(loaded => {
                const { error, data, status } = loaded
                if (status === 401) {
                    localStorage.removeItem("user")
                    dispatch(actionUser(null))
                    navigate("/login")
                    return
                }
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

                            {editingReplyId === review._id ? (
                                <form className="reply-form" onSubmit={(event) => handleReplySubmit(event, review)} noValidate>
                                    <label htmlFor={`admin-reply-${review._id}`}>Ответ магазина</label>
                                    <textarea
                                        id={`admin-reply-${review._id}`}
                                        rows={3}
                                        maxLength={1000}
                                        placeholder="Ответ появится под отзывом на странице товара"
                                        value={replyDraft}
                                        onChange={(event) => setReplyDraft(event.target.value)}
                                        disabled={savingReplyId === review._id}
                                    />
                                    {replyError && <p className="reply-error" role="alert">{replyError}</p>}
                                    <div className="reply-actions">
                                        <button type="button" className="reply-cancel-btn" onClick={cancelEditReply} disabled={savingReplyId === review._id}>
                                            Отмена
                                        </button>
                                        <button type="submit" className="reply-save-btn" disabled={savingReplyId === review._id}>
                                            {savingReplyId === review._id ? "Сохраняем…" : "Сохранить ответ"}
                                        </button>
                                    </div>
                                </form>
                            ) : (
                                <div className="reply-block">
                                    {review.admin_reply && (
                                        <div className="reply-view">
                                            <p className="reply-label">Ответ магазина</p>
                                            <p className="reply-text">{review.admin_reply}</p>
                                        </div>
                                    )}
                                    <button
                                        type="button"
                                        className="reply-edit-btn"
                                        onClick={() => startEditReply(review)}
                                        aria-label={`${review.admin_reply ? "Изменить ответ" : "Ответить"} на отзыв: ${review.author_name}`}
                                    >
                                        {review.admin_reply ? "Изменить ответ" : "Ответить на отзыв"}
                                    </button>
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

    .reply-block {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 6px;
        margin-top: 2px;
    }

    .reply-view {
        width: 100%;
        padding: 10px 12px;
        border-left: 3px solid var(--accent);
        border-radius: 0 10px 10px 0;
        background-color: var(--accent-tint);
    }

    .reply-label {
        font-size: 12px;
        font-weight: 700;
        color: var(--accent);
    }

    .reply-text {
        margin-top: 2px;
        font-size: 14px;
        line-height: 1.5;
        overflow-wrap: anywhere;
    }

    .reply-edit-btn {
        padding: 4px 0;
        font-size: 13px;
        font-weight: 600;
        color: var(--accent);
        cursor: pointer;
    }

    .reply-edit-btn:hover {
        text-decoration: underline;
    }

    .reply-form {
        display: flex;
        flex-direction: column;
        gap: 8px;
        margin-top: 2px;
        padding: 12px;
        border: 1px solid var(--border);
        border-radius: var(--radius-md);
        background-color: var(--surface-muted);
    }

    .reply-form label {
        font-size: 13px;
        font-weight: 600;
    }

    .reply-form textarea {
        width: 100%;
        padding: 9px 11px;
        border: 1px solid var(--border-strong);
        border-radius: var(--radius-sm);
        background-color: #fff;
        color: var(--ink);
        font-size: 14px;
        line-height: 1.5;
        resize: vertical;
    }

    .reply-form textarea:focus {
        outline: 0;
        border-color: var(--accent);
        box-shadow: 0 0 0 3px rgba(14, 92, 68, 0.14);
    }

    .reply-error {
        font-size: 13px;
        color: var(--danger);
    }

    .reply-actions {
        display: flex;
        justify-content: flex-end;
        gap: 8px;
    }

    .reply-cancel-btn,
    .reply-save-btn {
        height: 36px;
        padding: 0 14px;
        border-radius: 10px;
        font-size: 13px;
        font-weight: 600;
        cursor: pointer;
    }

    .reply-cancel-btn {
        border: 1px solid var(--border-strong);
        background-color: var(--surface);
        color: var(--ink);
    }

    .reply-cancel-btn:hover:not(:disabled) {
        border-color: var(--ink);
    }

    .reply-save-btn {
        background-color: var(--accent);
        color: #fff;
    }

    .reply-save-btn:hover:not(:disabled) {
        background-color: var(--accent-hover);
    }

    .reply-cancel-btn:disabled,
    .reply-save-btn:disabled {
        opacity: 0.55;
        cursor: default;
    }

    @media (max-width: 640px) {
        .review-rows {
            padding: 4px 14px;
        }
    }
`
