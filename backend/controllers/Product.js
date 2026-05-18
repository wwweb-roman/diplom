const Product = require("../models/Product")
const Category = require("../models/Category");
const chalk = require("chalk")


const getProducts = async (limit_page=5, query_text="", page=1, price_find, selected_category="all") => {
    const price_find_res = price_find == "more" ? -1 : 1
    let filter = { title: { $regex: query_text, $options: "i" } }

    if (selected_category !== "all") {
        // Сначала находим категорию по названию
        const category = await Category.findOne({ 
            $or: [
                { title: selected_category },
                { name: selected_category }
            ]
        })
        
        if (category) {
            filter.category = category._id
        }
    }


    products = await Product.find(filter)
    .populate({ path: "category" })
    .sort({ price: price_find_res })
    .limit(limit_page)
    .skip((page - 1) * limit_page)

    return products
}

const getProductsNoPopulate = async () => {
    products = await Product.find()
    return products
}

const getProduct = async (data) => {
    const { id } = data
    const product = await Product.findOne({ _id: id }).populate({ path: "category" })
    return product
}

const addProduct = async (data) => {
    const product = await Product.create(data)
    const products = await getProducts()
    return products
}

const deleteProduct = async (id) => {
    const product = await Product.deleteOne({ _id: id })
    return await getProducts()
}

const getCountProducts = async () => {
    return await Product.countDocuments()
}

module.exports = {
    getProducts,
    getProductsNoPopulate,
    getProduct,
    addProduct,
    deleteProduct,
    getCountProducts
};