import { request } from "./request"

export const postLogout = () => request("/logout", { method: "POST" })
