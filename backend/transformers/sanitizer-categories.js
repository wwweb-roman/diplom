const sanitizerCategories = (categories) => {
    const newCategories = []
    categories.forEach((category, index) => newCategories.push({ id: String(category._id), name: category.name }))
    return newCategories
}

module.exports = { sanitizerCategories }