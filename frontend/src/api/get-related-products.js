import { request } from "./request"

export const getRelatedProducts = (id) => request(`/product/${id}/related`)
