import { request } from "./request"

export const createPayment = (orderId) => request(`/orders/${orderId}/payment`, { method: "POST" })
