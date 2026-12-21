import { jsonRequest } from "./request"

export const putAdminData = (activeSection, data) => jsonRequest(`/admin/${activeSection}`, "PUT", data)
