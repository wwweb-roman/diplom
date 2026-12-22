import { request } from "./request"

export const getProductReviews = (productId) => request(`/product/${productId}/reviews`)
