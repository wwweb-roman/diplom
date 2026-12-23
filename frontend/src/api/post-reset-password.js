import { jsonRequest } from "./request"

export const resetPassword = (token, data) => jsonRequest(`/password-reset/${encodeURIComponent(token)}`, "POST", data)
