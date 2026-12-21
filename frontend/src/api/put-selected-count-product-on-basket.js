import { jsonRequest } from "./request"

export const putSelectedCountProductOnBasket = (userId, productId, selected_count) => jsonRequest(
    `/basket/${userId}/${productId}/selected_count`,
    "PUT",
    { selected_count }
)
