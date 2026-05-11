const Category = require("../models/Category")


const getCategories = async () => {
    const categories = await Category.find()
    return categories
}

const addCategory = async (data) => {
    const category = await Category.create(data)
    const categories = await getCategories()
    return categories
}

const deleteCategory = async (id) => {
    const category =  await Category.deleteOne({ _id: id })
    return await getCategories()
}

module.exports = { getCategories, addCategory, deleteCategory };