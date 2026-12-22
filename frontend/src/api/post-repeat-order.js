import { request } from "./request"

export const repeatOrder = (orderId) => request(`/orders/${orderId}/repeat`, { method: "POST" })
