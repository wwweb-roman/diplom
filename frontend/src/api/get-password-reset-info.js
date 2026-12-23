import { request } from "./request"

export const getPasswordResetInfo = (token) => request(`/password-reset/${encodeURIComponent(token)}`)
