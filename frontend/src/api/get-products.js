import { request } from "./request"

export const getProducts = (limit_page, query_text, page, priceFind, selectedCategory) => {
    const params = new URLSearchParams({
        limit_page,
        query_text,
        page,
        price_find: priceFind,
        selected_category: selectedCategory
    })
    return request(`/products?${params}`)
}
