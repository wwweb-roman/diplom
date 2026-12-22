import { jsonRequest } from "./request"

export const postOrder = (data) => jsonRequest("/orders", "POST", data)
