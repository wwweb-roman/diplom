const Product = require("../models/Product")
const Category = require("../models/Category");
const chalk = require("chalk")


const getProducts = async (limit_page=5, query_text="", page=1) => {
    console.log(limit_page, query_text, page)
    products = await Product.find({title: {$regex: query_text, $options: "i"}})
    .populate({ path: "category" })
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