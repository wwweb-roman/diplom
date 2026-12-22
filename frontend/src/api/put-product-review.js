import { jsonRequest } from "./request"

export const putProductReview = (productId, data) => jsonRequest(`/product/${productId}/reviews`, "PUT", data)
