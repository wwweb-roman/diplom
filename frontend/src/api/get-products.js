export const getProducts = (limit_page, query_text, page, priceFind, selectedCategory) => (
    fetch(`http://localhost:3000/products?limit_page=${limit_page}&query_text=${query_text}&page=${page}&price_find=${priceFind}&selected_category=${selectedCategory}`, {credentials: 'include'}).then(loaded => loaded.json())
)
