const Product = require("../models/Product")
const Category = require("../models/Category");
const chalk = require("chalk")


const getProducts = async () => {
    products = await Product.find().populate({ path: "category" })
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

module.exports = {
    getProducts,
    getProduct,
    addProduct
};