import { request } from "./request"

export const deleteProductReview = (productId, reviewId) => request(
    `/product/${productId}/reviews/${reviewId}`,
    { method: "DELETE" }
)
