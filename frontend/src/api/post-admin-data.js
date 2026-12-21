import { jsonRequest } from "./request"

export const postAdminData = (activeSection, data) => jsonRequest(`/admin/${activeSection}`, "POST", data)
