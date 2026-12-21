import { request } from "./request"

export const deleteAdminData = (activeSection, id) => request(
    `/admin/${activeSection}/${id}`,
    { method: "DELETE" }
)
