const User = require("../models/User")
const Basket = require("../models/Basket")
const bcrypt = require("bcrypt")
const { generate } = require("../helpers/token")

const register = async (req, res) => {
    const { name, login, password } = req.body

    if (!password) throw new Error("Password is empty")

    const passwordHash = await bcrypt.hash(password, 10)

    const user = await User.create({ name, login, password: passwordHash, role: 2 })

    const token = generate({ id: user.id })

    const isBasket = await Basket.findOne({ user: user.id })
    if (!isBasket) {
        const basket = await Basket.create({ user: user.id, products: [] })
    }

    return { user, token }
}

const login = async (req, res) => {
    const { login, password } = req.body

    const user = await User.findOne({ login })

    if (!user) throw new Error("User not defined")

    const isPasswordMatch = await bcrypt.compare(password, user.password)

    if (!isPasswordMatch) throw new Error("Password invalid")

    const token = generate({ id: user.id })

    const isBasket = await Basket.findOne({ user: user.id })
    if (!isBasket) {
        const basket = await Basket.create({ user: user.id, products: [] })
    }

    return { token, user }
}

const getUsers = async () => {
    const users = await User.find()
    return users
}

const addUsers = async (data) => {
    const { name, login, password, role } = data

    if (!password) throw new Error("Password is empty")

    const passwordHash = await bcrypt.hash(password, 10)

    const user = await User.create({ name, login, password: passwordHash, role })
    const users = await getUsers()
    return users
}

const updateUser = async (data) => {
    console.log(data)
    const updatedUser = await User.findByIdAndUpdate(
        data._id,           // ID пользователя
        data,       // Объект с полями для обновления
        {
            new: true,    // Возвращает обновленный документ (а не старый)
            runValidators: true // Запускает валидацию схемы
        })

    console.log("UPDATE", updatedUser)

    const users = await getUsers()
    return users
}

const deleteUser = async (id) => {
    const user = await User.deleteOne({ _id: id })
    return await getUsers()
}


module.exports = {
    register,
    login,
    getUsers,
    addUsers,
    updateUser,
    deleteUser
}