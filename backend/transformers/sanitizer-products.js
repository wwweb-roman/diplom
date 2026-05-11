const sanitizerProducts = (products) => {
    const newProducts = []
    products.forEach((product, index) => newProducts.push({ id: String(product._id), name: product.title }))
    return newProducts
}

module.exports = { sanitizerProducts }