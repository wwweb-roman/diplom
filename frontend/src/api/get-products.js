import { request } from "./request"

const buildParams = (filters = {}) => {
    const params = new URLSearchParams()
    const add = (key, value) => {
        if (value !== undefined && value !== null && value !== "") params.set(key, value)
    }

    add("limit_page", filters.limit_page)
    add("query_text", filters.query_text)
    add("page", filters.page)
    add("sort", filters.sort)
    add("selected_category", filters.selected_category)
    add("price_min", filters.price_min)
    add("price_max", filters.price_max)
    if (filters.in_stock) params.set("in_stock", "1")
    if (filters.discounted) params.set("discounted", "1")
    add("rating_min", filters.rating_min)
    if (Array.isArray(filters.color) && filters.color.length) params.set("color", filters.color.join(","))

    return params
}

export const getProducts = (filters = {}) => request(`/products?${buildParams(filters)}`)

// Счётчики для панели фильтров: категории, цвета, диапазон цен, наличие, скидки, рейтинг
export const getProductFacets = (filters = {}) => request(`/products/facets?${buildParams(filters)}`)
