import { request } from "./request"

export const getAdminData = (activeSection) => request(`/admin/${activeSection}`)
