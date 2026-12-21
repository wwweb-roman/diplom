import { jsonRequest } from "./request"

export const postRegistr = (formData) => jsonRequest("/register", "POST", formData)
