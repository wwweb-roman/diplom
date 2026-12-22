import { request } from "./request"

export const getPayment = (paymentId) => request(`/payments/${paymentId}`)
