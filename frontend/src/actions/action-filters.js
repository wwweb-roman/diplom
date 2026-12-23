// Частичное обновление фильтров каталога: { priceMin, priceMax, colors, inStock, discounted, ratingMin }
export const actionFilters = (filters) => {
    return {
        type: "SET_FILTERS",
        payload: filters
    }
}
