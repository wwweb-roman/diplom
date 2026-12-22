import { request } from "./request"

export const postOrder = () => request("/orders", { method: "POST" })
