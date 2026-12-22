import { jsonRequest } from "./request"

export const putProfilePassword = (data) => jsonRequest("/profile/password", "PUT", data)
