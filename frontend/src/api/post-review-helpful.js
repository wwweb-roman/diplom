import { request } from "./request"

// Отметка «Полезный отзыв»: повторный вызов снимает отметку
export const postReviewHelpful = (productId, reviewId) => request(
    `/product/${productId}/reviews/${reviewId}/helpful`,
    { method: "POST" }
)
