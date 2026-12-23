import { request } from "./request"

// Активные подборки и баннеры для главной страницы
export const getCollections = () => request("/collections")
