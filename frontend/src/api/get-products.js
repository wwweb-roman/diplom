export const getProducts = (limit_page, query_text, page) => (
    fetch(`http://localhost:3000/products?limit_page=${limit_page}&query_text=${query_text}&page=${page}`, {credentials: 'include'}).then(loaded => loaded.json())
)
