import { jsonRequest } from "./request"

export const postValidatePromo = (data) => jsonRequest("/promo-codes/validate", "POST", data)
