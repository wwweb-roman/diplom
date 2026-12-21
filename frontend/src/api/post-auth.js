import { jsonRequest } from "./request"

export const postAuth = (formData) => jsonRequest("/login", "POST", formData)
