import { request } from "./request"

export const getMe = () => request("/me")
