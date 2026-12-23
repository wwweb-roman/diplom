import { request } from "./request"

// Живые подсказки поиска: товары с миниатюрами и категории
export const getSearchSuggestions = (query) => request(`/search/suggestions?q=${encodeURIComponent(query)}`)
