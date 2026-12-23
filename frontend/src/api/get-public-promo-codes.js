import { request } from "./request"

// Действующие промокоды для публичной страницы «Акции»
export const getPublicPromoCodes = () => request("/promo-codes/public")
