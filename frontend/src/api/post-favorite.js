import { request } from "./request"

export const postFavorite = (productId) => request(`/favorites/${productId}`, { method: "POST" })
