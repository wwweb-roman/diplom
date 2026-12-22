import { request } from "./request"

export const getOrders = () => request("/orders")
