import { jsonRequest } from "./request"

export const postProductReview = (productId, data) => jsonRequest(`/product/${productId}/reviews`, "POST", data)
