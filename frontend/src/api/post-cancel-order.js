import { jsonRequest } from "./request"

export const cancelOrder = (orderId, reason = "") => jsonRequest(`/orders/${orderId}/cancel`, "POST", { reason })
