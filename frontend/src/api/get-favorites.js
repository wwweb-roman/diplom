import { request } from "./request"

export const getFavorites = () => request("/favorites")
