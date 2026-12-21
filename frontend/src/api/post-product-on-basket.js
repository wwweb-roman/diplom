import { jsonRequest } from "./request"

export const postProductOnBasket = (userId, productId) => jsonRequest(
    `/basket/${userId}/${productId}`,
    "POST",
    { product: productId, selected_count: 1 }
)
