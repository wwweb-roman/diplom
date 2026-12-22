import { jsonRequest } from "./request"

export const payPayment = (paymentId, cardData) => jsonRequest(`/payments/${paymentId}/pay`, "POST", cardData)
