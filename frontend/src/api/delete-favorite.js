import { request } from "./request"

export const deleteFavorite = (productId) => request(`/favorites/${productId}`, { method: "DELETE" })
