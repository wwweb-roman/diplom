import { request } from "./request"

export const getProduct = (id) => request(`/product/${id}`)
