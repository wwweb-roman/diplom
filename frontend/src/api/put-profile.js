import { jsonRequest } from "./request"

export const putProfile = (data) => jsonRequest("/profile", "PUT", data)
