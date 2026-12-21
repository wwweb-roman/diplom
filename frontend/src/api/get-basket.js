import { request } from "./request"

export const getBasket = (userId) => request(`/basket/${userId}`)
