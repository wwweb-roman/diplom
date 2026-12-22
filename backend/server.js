const express = require("express")
const cors = require("cors")
const cookieParser = require("cookie-parser")

const { pool } = require("./db")
const { register, login, getUsers, addUsers, updateUser, deleteUser } = require("./controllers/User")
const {
    getProducts,
    getProduct,
    addProduct,
    updateProduct,
    deleteProduct,
    getProductsNoPopulate,
    getCountProducts
} = require("./controllers/Product")
const { getBasket, addProductOnBasket, deleteProductOnBasket, putProductOnBasketSelectedCount } = require("./controllers/Basket")
const { createOrder, getOrders, getAllOrders, updateOrderStatus } = require("./controllers/Order")
const { getCategories, addCategory, updateCategory, deleteCategory } = require("./controllers/Category")
const authenticated = require("./middlewares/authenticated")
const hasRole = require("./middlewares/hasRole")
const ROLES = require("./constants/roles")

const port = 3000

const server = express()

server.use(cors({
    origin: 'http://localhost:5173',
    credentials: true
}));
server.use(cookieParser())
server.use(express.json())

server.post("/register", async (req, res) => {
    try {
        const { token, user } = await register(req, res)

        res.cookie("token", token, { httpOnly: true })
            .send({ error: null, data: user })
    } catch (e) {
        res.send({ error: e.message, data: null })
    }
})

server.post("/login", async (req, res) => {
    try {
        const { token, user } = await login(req, res)
        res.cookie("token", token, { httpOnly: true })
            .send({ error: null, data: user })

    } catch (e) {
        res.send({ error: e.message, data: null })
    }
})

server.post("/logout", (req, res) => {
    try {
        res.clearCookie("token")
            .send({ error: null, data: null })
    } catch (e) {
        res.send({ error: e.message, data: null })
    }
})

// Текущий пользователь по cookie (проверка сессии при загрузке приложения)
server.get("/me", authenticated, (req, res) => {
    res.send({ error: null, data: req.user })
})

// Корзина доступна только её владельцу
const isBasketOwner = (req, res, next) => {
    if (req.user._id !== Number(req.params.userId)) {
        res.status(403).send({ error: "Access denied", data: null })
        return
    }
    next()
}

// page Products

server.get("/products", async (req, res) => {
    try {
        const { limit_page, query_text, page, price_find, selected_category } = req.query

        const products = await getProducts(limit_page, query_text, page, price_find, selected_category)
        res.send({ error: null, data: products })

    } catch (e) {
        res.send({ error: e.message || "Unknown error", data: null })
    }
})

server.get("/categories", async (req, res) => {
    try {
        const categories = await getCategories()

        res.send({ error: null, data: categories })

    } catch (e) {
        res.send({ error: e.message || "Unknown error", data: null })
    }
})

server.get("/count_products", async (req, res) => {
    try {
        const count_products = await getCountProducts()
        res.send({ error: null, data: count_products })
    } catch(e) {
        res.send({ error: e.message || "Unknown error", data: null })
    }
})

// page Product

server.get("/product/:id", authenticated, async (req, res) => {
    try {
        const data = req.params
        const product = await getProduct(data)
        res.send({ error: null, data: product })

    } catch (e) {
        res.send({ error: e.message || "Unknown error", data: null })
    }
})

server.get("/basket/:userId", authenticated, isBasketOwner, async (req, res) => {
    try {
        const data = req.params
        const basket = await getBasket(data)
        res.send({ error: null, data: basket })
    } catch (e) {
        res.send({ error: e.message || "Unknown error", data: null })
    }
})

// page Basket

server.post("/basket/:userId/:productId", authenticated, isBasketOwner, async (req, res) => {
    try {
        const data = { userId: req.params.userId, productAndSelectedCount: req.body }
        const basket = await addProductOnBasket(data)

        res.send({ error: null, data: basket })
    } catch (e) {
        res.send({ error: e.message || "Unknown error", data: null })
    }
})

server.delete("/basket/:userId/:productId", authenticated, isBasketOwner, async (req, res) => {
    try {
        const data = req.params
        const basket = await deleteProductOnBasket(data)

        res.send({ error: null, data: basket })
    } catch (e) {
        res.send({ error: e.message || "Unknown error", data: null })
    }
})

server.put("/basket/:userId/:productId/selected_count", authenticated, isBasketOwner, async (req, res) => {
    try {
        const data = { userId: req.params.userId, productId: req.params.productId, selected_count: req.body.selected_count }

        const basket = await putProductOnBasketSelectedCount(data)
        
        res.send({ error: null, data: basket })
    } catch (e) {
        res.send({ error: e.message || "Unknown error", data: null })
    }
})

// page Orders

server.get("/orders", authenticated, async (req, res) => {
    try {
        const orders = await getOrders(req.user._id)
        res.send({ error: null, data: orders })
    } catch (e) {
        res.status(500).send({ error: "Не удалось загрузить заказы", data: null })
    }
})

server.post("/orders", authenticated, async (req, res) => {
    try {
        const order = await createOrder(req.user._id)
        res.status(201).send({ error: null, data: order })
    } catch (e) {
        if (e.status) {
            res.status(e.status).send({ error: e.message, data: null })
        } else {
            res.status(500).send({ error: "Не удалось оформить заказ", data: null })
        }
    }
})

// page Admin

server.get("/admin/:model", authenticated, hasRole([ROLES.ADMIN]), async (req, res) => {
    try {
        const { model } = req.params
        if (model == "users") {
            const users = await getUsers()
            // const data = sanitizerUsers(users)
            res.send({error: null, data: users })
        } else if (model == "products") {
            const products = await getProductsNoPopulate()
            // const data = sanitizerProducts(products)
            res.send({error: null, data: products})
        } else if (model == "categories") {
            const categories = await getCategories()
            // const data = sanitizerCategories(categories)
            res.send({error: null, data: categories})
        } else if (model == "orders") {
            const orders = await getAllOrders()
            res.send({ error: null, data: orders })
        } else {
            res.send({ error: "No data model", data: null })
        }
    } catch(e) {
        res.send({ error: e.message || "Unknown error", data: null })
    }
})

server.post("/admin/:model", authenticated, hasRole([ROLES.ADMIN]), async (req, res) => {
    try {
        const { model } = req.params
        const data = req.body

        if (model == "users") {
            const users = await addUsers(data)
            res.send({error: null, data: users })
        } else if (model == "products") {
            const products = await addProduct(data)
            res.send({error: null, data: products})
        } else if (model == "categories") {
            const categories = await addCategory(data)
            res.send({error: null, data: categories})
        } else {
            res.send({ error: "No data model", data: null })
        }
    } catch(e) {
        res.send({ error: e.message || "Unknown error", data: null })
    }
})

server.put("/admin/:model", authenticated, hasRole([ROLES.ADMIN]), async (req, res) => {

    try {
        const { model } = req.params
        const data = req.body

        if (model == "users") {
            const users = await updateUser(data)
            res.send({error: null, data: users })
        } else if (model == "products") {
            const products = await updateProduct(data)
            res.send({error: null, data: products})
        } else if (model == "categories") {
            const categories = await updateCategory(data)
            res.send({error: null, data: categories})
        } else if (model == "orders") {
            const orders = await updateOrderStatus(data._id, data.status)
            res.send({ error: null, data: orders })
        } else {
            res.send({ error: "No data model", data: null })
        }
    } catch(e) {
        res.send({ error: e.message || "Unknown error", data: null })
    }
})

server.delete("/admin/:model/:id", authenticated, hasRole([ROLES.ADMIN]), async (req, res) => {
    try {
        const { model, id } = req.params

        if (model == "users") {
            const users = await deleteUser(id)
            res.send({error: null, data: users })
        } else if (model == "products") {
            const products = await deleteProduct(id)
            res.send({error: null, data: products})
        } else if (model == "categories") {
            const categories = await deleteCategory(id)
            res.send({error: null, data: categories})
        } else {
            res.send({ error: "No data model", data: null })
        }
    } catch(e) {
        res.send({ error: e.message || "Unknown error", data: null })
    }
})

const start = async () => {
    try {
        await pool.query("SELECT 1")
        console.log("Connect PostgreSQL")
        server.listen(port, () => {
            console.log(`Server started on port: ${port}`)
        })
    } catch (e) {
        console.error("PostgreSQL connection error:", e.message)
        process.exit(1)
    }
}

start()