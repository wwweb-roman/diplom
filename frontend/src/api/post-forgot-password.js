import { jsonRequest } from "./request"

export const requestPasswordReset = (email) => jsonRequest("/password-reset/request", "POST", { email })
