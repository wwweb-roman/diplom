import { request } from "./request"

export const deleteProductOnBasket = (userId, productId) => request(
    `/basket/${userId}/${productId}`,
    { method: "DELETE" }
)
