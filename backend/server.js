const express = require("express")
const cors = require("cors")
const cookieParser = require("cookie-parser")
const helmet = require("helmet")

const { pool } = require("./db")
const { register, login, getUsers, addUsers, updateUser, deleteUser, updateProfile, changePassword } = require("./controllers/User")
const {
    getProducts,
    getProductFacets,
    getSearchSuggestions,
    getProduct,
    getRelatedProducts,
    addProduct,
    updateProduct,
    deleteProduct,
    getProductsNoPopulate
} = require("./controllers/Product")
const { getBasket, addProductOnBasket, deleteProductOnBasket, putProductOnBasketSelectedCount } = require("./controllers/Basket")
const { createOrder, getOrders, getAllOrders, updateOrderStatus, cancelOrderByUser, repeatOrder } = require("./controllers/Order")
const { getReviewBundle, createReview, updateReview, deleteReview, toggleReviewHelpful, replyToReview, getAllReviews, deleteReviewByAdmin } = require("./controllers/Review")
const optionalAuthenticated = require("./middlewares/optionalAuthenticated")
const { UPLOADS_ROOT, SEED_PHOTOS_DIR, handleReviewPhotoUpload, removeUploadedFiles } = require("./helpers/uploads")
const { getEmailTemplates, updateEmailTemplate, getEmailLog } = require("./helpers/order-emails")
const { getFavorites, addFavorite, removeFavorite } = require("./controllers/Favorite")
const { getDashboard } = require("./controllers/Dashboard")
const {
    getPromoCodes,
    getPublicPromoCodes,
    addPromoCode,
    updatePromoCode,
    deletePromoCode,
    validatePromoCode
} = require("./controllers/PromoCode")
const {
    createPaymentAttempt,
    getPayment,
    payWithTestCard,
    handleWebhook,
    handleYooKassaWebhook
} = require("./controllers/Payment")
const {
    requestPasswordReset,
    validateResetToken,
    resetPassword
} = require("./controllers/PasswordReset")
const { getCategories, addCategory, updateCategory, deleteCategory } = require("./controllers/Category")
const { getPublicCollections, getAllCollections, addCollection, updateCollection, deleteCollection } = require("./controllers/Collection")
const authenticated = require("./middlewares/authenticated")
const hasRole = require("./middlewares/hasRole")
const ROLES = require("./constants/roles")
const { authCookieOptions, clearAuthCookie } = require("./helpers/cookies")
const { assertConfigured: assertJwtConfigured } = require("./helpers/token")
const { APK_FILENAME, findAndroidApk } = require("./helpers/android-apk")
const {
    authLimiter,
    registerLimiter,
    passwordResetLimiter,
    promoValidateLimiter
} = require("./middlewares/rateLimiters")

const port = Number(process.env.PORT) || 3000

const normalizeOrigin = (value) => String(value || "").trim().replace(/\/+$/, "")

// Разрешённые источники: локальный фронтенд, CLIENT_URL из .env и дополнительные через запятую
const getAllowedOrigins = () => {
    const origins = new Set(["http://localhost:5173", "http://127.0.0.1:5173"])
    for (const raw of [process.env.CLIENT_URL, process.env.CORS_ORIGINS]) {
        String(raw || "")
            .split(",")
            .map(normalizeOrigin)
            .filter(Boolean)
            .forEach((origin) => origins.add(origin))
    }
    return origins
}

const getAllowedHeaders = () => [
    "Origin",
    "Referer",
    "X-Requested-With",
    "X-Signature",
    "Accept",
    "Content-Type",
    "Authorization"
]

const server = express()

server.use(helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
    contentSecurityPolicy: {
        directives: {
            defaultSrc: ["'none'"],
            baseUri: ["'none'"],
            frameAncestors: ["'none'"],
            formAction: ["'self'"]
        }
    }
}))

server.use(cors({
    origin(origin, callback) {
        // Запросы без Origin (curl, мобильные приложения, webhook) не являются браузерным CORS
        if (!origin) {
            callback(null, true)
            return
        }
        callback(null, getAllowedOrigins().has(normalizeOrigin(origin)))
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: getAllowedHeaders()
}))
server.use(cookieParser())
server.use(express.json({ limit: "1mb" }))

// Защита от CSRF для браузерных state-changing запросов: disallowed Origin блокируем.
// Запросы без Origin (тесты, curl, серверные webhook) пропускаем — их подлинность проверяют
// SameSite=Lax cookie, HMAC-подпись или авторизация.
server.use((req, res, next) => {
    if (!["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) {
        next()
        return
    }
    const origin = req.get("origin")
    if (!origin) {
        next()
        return
    }
    const normalized = normalizeOrigin(origin)
    const ownOrigin = normalizeOrigin(`${req.protocol}://${req.get("host")}`)
    if (getAllowedOrigins().has(normalized) || normalized === ownOrigin) {
        next()
        return
    }
    res.status(403).send({ error: "Запрос с недопустимого источника", data: null })
})

// Статика: демо-фото отзывов из репозитория и загруженные пользователями файлы
server.use("/uploads/seed", express.static(SEED_PHOTOS_DIR))
server.use("/uploads", express.static(UPLOADS_ROOT))

// Скачивание Android-приложения из футера сайта (файл отдаётся как attachment)
server.get("/downloads/vitrina-android.apk", (req, res) => {
    const apk = findAndroidApk()
    if (!apk) {
        res.status(404).send({
            error: "APK пока не собран. Запустите mobile/build-apk.ps1",
            data: null
        })
        return
    }

    res.download(
        apk.path,
        APK_FILENAME,
        {
            headers: {
                "Content-Type": "application/vnd.android.package-archive",
                "Cache-Control": "no-cache"
            }
        },
        (error) => {
            if (error && !res.headersSent) {
                console.error("[apk] Не удалось отправить APK:", error.message)
                res.status(500).send({ error: "Не удалось отправить APK", data: null })
            }
        }
    )
})

// Статусы ошибок авторизации/регистрации. Неизвестные ошибки не отдаём клиенту как есть.
const AUTH_ERROR_STATUS = {
    "Invalid login or password": 401,
    "Password is empty": 400,
    "Invalid email": 400,
    "Invalid name": 400,
    "Invalid login": 400,
    "Invalid role": 400,
    "Password must be from 6 to 60 characters": 400,
    "Email already exists": 409,
    "Login already exists": 409
}

const sendAuthError = (res, e) => {
    const status = e.status || AUTH_ERROR_STATUS[e.message]
    if (status) {
        res.status(status).send({ error: e.message, data: null })
        return
    }
    console.error("[auth]", e)
    res.status(500).send({ error: "Не удалось выполнить запрос. Попробуйте позже", data: null })
}

server.post("/register", registerLimiter, async (req, res) => {
    try {
        const { token, user } = await register(req, res)

        res.cookie("token", token, authCookieOptions())
            .send({ error: null, data: user })
    } catch (e) {
        sendAuthError(res, e)
    }
})

server.post("/login", authLimiter, async (req, res) => {
    try {
        const { token, user } = await login(req, res)
        res.cookie("token", token, authCookieOptions())
            .send({ error: null, data: user })

    } catch (e) {
        sendAuthError(res, e)
    }
})

server.post("/logout", (req, res) => {
    try {
        clearAuthCookie(res)
            .send({ error: null, data: null })
    } catch (e) {
        res.send({ error: e.message, data: null })
    }
})

// Текущий пользователь по cookie (проверка сессии при загрузке приложения)
server.get("/me", authenticated, (req, res) => {
    res.send({ error: null, data: req.user })
})

// Профиль: смена имени и пароля
server.put("/profile", authenticated, async (req, res) => {
    try {
        const user = await updateProfile(req.user._id, req.body)
        res.send({ error: null, data: user })
    } catch (e) {
        if (e.status) res.status(e.status).send({ error: e.message, data: null })
        else res.status(500).send({ error: "Не удалось сохранить профиль", data: null })
    }
})

server.put("/profile/password", authenticated, async (req, res) => {
    try {
        await changePassword(req.user._id, req.body)
        res.send({ error: null, data: null })
    } catch (e) {
        if (e.status) res.status(e.status).send({ error: e.message, data: null })
        else res.status(500).send({ error: "Не удалось изменить пароль", data: null })
    }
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
        // limit_page, query_text, page, sort (или устаревший price_find), selected_category,
        // price_min, price_max, color, in_stock, discounted, rating_min
        const products = await getProducts(req.query)
        res.send({ error: null, data: products })

    } catch (e) {
        res.send({ error: e.message || "Unknown error", data: null })
    }
})

// Счётчики для панели фильтров: категории, цвета, диапазон цен, наличие, скидки, рейтинг
server.get("/products/facets", async (req, res) => {
    try {
        const facets = await getProductFacets(req.query)
        res.send({ error: null, data: facets })
    } catch (e) {
        res.send({ error: e.message || "Unknown error", data: null })
    }
})

// Живые подсказки поиска: товары с миниатюрами и категории
server.get("/search/suggestions", async (req, res) => {
    try {
        const data = await getSearchSuggestions(req.query)
        res.send({ error: null, data })
    } catch (e) {
        res.status(500).send({ error: "Не удалось загрузить подсказки поиска", data: null })
    }
})

// Подборки и баннеры на главной: только активные, с превью товаров
server.get("/collections", async (req, res) => {
    try {
        const data = await getPublicCollections()
        res.send({ error: null, data })
    } catch (e) {
        res.status(500).send({ error: "Не удалось загрузить подборки", data: null })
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

// page Product

// Карточка товара доступна всем, в том числе гостям
server.get("/product/:id", async (req, res) => {
    try {
        const data = req.params
        const product = await getProduct(data)
        res.send({ error: null, data: product })

    } catch (e) {
        res.send({ error: e.message || "Unknown error", data: null })
    }
})

// Похожие товары и «С этим покупают» для карточки товара
server.get("/product/:id/related", async (req, res) => {
    try {
        const data = await getRelatedProducts(req.params.id)
        res.send({ error: null, data })
    } catch (e) {
        if (e.status) res.status(e.status).send({ error: e.message, data: null })
        else res.status(500).send({ error: "Не удалось загрузить похожие товары", data: null })
    }
})

// Отзывы товара: читать могут все, оставлять и менять — только авторизованные
server.get("/product/:id/reviews", optionalAuthenticated, async (req, res) => {
    try {
        const productId = Number(req.params.id)
        if (!Number.isInteger(productId)) {
            res.send({ error: "Товар не найден", data: null })
            return
        }
        const data = await getReviewBundle(productId, req.user || null)
        res.send({ error: null, data })
    } catch (e) {
        res.status(500).send({ error: "Не удалось загрузить отзывы", data: null })
    }
})

// Отметка «Полезный отзыв» (переключается повторным запросом)
server.post("/product/:id/reviews/:reviewId/helpful", authenticated, async (req, res) => {
    try {
        const data = await toggleReviewHelpful(req.user, Number(req.params.id), Number(req.params.reviewId))
        sendReviewResult(res, data)
    } catch (e) {
        sendReviewError(res, e, "Не удалось обновить отметку полезности")
    }
})

const sendReviewResult = (res, data, status = 200) => res.status(status).send({ error: null, data })
const sendReviewError = (res, e, fallback) => {
    if (e.status) res.status(e.status).send({ error: e.message, data: null })
    else res.status(500).send({ error: fallback, data: null })
}

server.post("/product/:id/reviews", authenticated, handleReviewPhotoUpload, async (req, res) => {
    try {
        const data = await createReview(req.user, Number(req.params.id), req.body, req.files || [])
        sendReviewResult(res, data, 201)
    } catch (e) {
        // Отзыв не сохранился — только что загруженные фото не должны остаться на диске
        await removeUploadedFiles(req.files || [])
        sendReviewError(res, e, "Не удалось сохранить отзыв")
    }
})

server.put("/product/:id/reviews", authenticated, handleReviewPhotoUpload, async (req, res) => {
    try {
        const data = await updateReview(req.user, Number(req.params.id), req.body, req.files || [])
        sendReviewResult(res, data)
    } catch (e) {
        await removeUploadedFiles(req.files || [])
        sendReviewError(res, e, "Не удалось сохранить отзыв")
    }
})

server.delete("/product/:id/reviews/:reviewId", authenticated, async (req, res) => {
    try {
        const data = await deleteReview(req.user, Number(req.params.id), Number(req.params.reviewId))
        sendReviewResult(res, data)
    } catch (e) {
        sendReviewError(res, e, "Не удалось удалить отзыв")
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

// page Favorites

server.get("/favorites", authenticated, async (req, res) => {
    try {
        const data = await getFavorites(req.user._id)
        res.send({ error: null, data })
    } catch (e) {
        res.status(500).send({ error: "Не удалось загрузить избранное", data: null })
    }
})

server.post("/favorites/:productId", authenticated, async (req, res) => {
    try {
        const data = await addFavorite(req.user._id, Number(req.params.productId))
        res.status(201).send({ error: null, data })
    } catch (e) {
        if (e.status) res.status(e.status).send({ error: e.message, data: null })
        else res.status(500).send({ error: "Не удалось добавить в избранное", data: null })
    }
})

server.delete("/favorites/:productId", authenticated, async (req, res) => {
    try {
        const data = await removeFavorite(req.user._id, Number(req.params.productId))
        res.send({ error: null, data })
    } catch (e) {
        res.status(500).send({ error: "Не удалось убрать из избранного", data: null })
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
        // В теле запроса — контакты получателя, способ доставки, адрес и оплата
        const order = await createOrder(req.user._id, req.body)
        res.status(201).send({ error: null, data: order })
    } catch (e) {
        if (e.status) {
            res.status(e.status).send({ error: e.message, data: null })
        } else {
            res.status(500).send({ error: "Не удалось оформить заказ", data: null })
        }
    }
})

// Отмена заказа покупателем (только свой заказ в статусе «Новый» или «В обработке»)
server.post("/orders/:id/cancel", authenticated, async (req, res) => {
    try {
        const data = await cancelOrderByUser(req.user, Number(req.params.id), req.body)
        res.send({ error: null, data })
    } catch (e) {
        if (e.status) res.status(e.status).send({ error: e.message, data: null })
        else res.status(500).send({ error: "Не удалось отменить заказ", data: null })
    }
})

// Повторить заказ: товары из заказа попадают в корзину
server.post("/orders/:id/repeat", authenticated, async (req, res) => {
    try {
        const data = await repeatOrder(req.user._id, Number(req.params.id))
        res.send({ error: null, data })
    } catch (e) {
        if (e.status) res.status(e.status).send({ error: e.message, data: null })
        else res.status(500).send({ error: "Не удалось повторить заказ", data: null })
    }
})

// --- Восстановление пароля ---

const sendPasswordResetError = (res, e, fallback) => {
    if (e.status) res.status(e.status).send({ error: e.message, data: null })
    else res.status(500).send({ error: fallback, data: null })
}

// Запрос ссылки для сброса пароля: письмо на e-mail или ссылка в ответе (без SMTP)
server.post("/password-reset/request", passwordResetLimiter, async (req, res) => {
    try {
        const data = await requestPasswordReset(req.body)
        res.send({ error: null, data })
    } catch (e) {
        sendPasswordResetError(res, e, "Не удалось отправить ссылку для сброса пароля")
    }
})

// Проверка ссылки перед показом формы нового пароля
server.get("/password-reset/:token", async (req, res) => {
    try {
        const data = await validateResetToken(req.params.token)
        res.send({ error: null, data })
    } catch (e) {
        sendPasswordResetError(res, e, "Не удалось проверить ссылку")
    }
})

// Установка нового пароля по одноразовой ссылке
server.post("/password-reset/:token", async (req, res) => {
    try {
        const data = await resetPassword(req.params.token, req.body)
        res.send({ error: null, data })
    } catch (e) {
        sendPasswordResetError(res, e, "Не удалось изменить пароль")
    }
})

// --- Онлайн-оплата ---

const sendPaymentError = (res, e, fallback) => {
    if (e.status) res.status(e.status).send({ error: e.message, data: null })
    else res.status(500).send({ error: fallback, data: null })
}

// Webhook встроенного эмулятора: без cookie, подлинность проверяется HMAC-подписью
server.post("/payments/webhook", async (req, res) => {
    try {
        const data = await handleWebhook(req.body, req.get("X-Signature"))
        res.send({ error: null, data })
    } catch (e) {
        sendPaymentError(res, e, "Не удалось обработать уведомление")
    }
})

// Webhook ЮKassa: подлинность подтверждается запросом платежа к API ЮKassa
server.post("/payments/webhook/yookassa", async (req, res) => {
    try {
        const data = await handleYooKassaWebhook(req.body)
        res.send({ error: null, data })
    } catch (e) {
        sendPaymentError(res, e, "Не удалось обработать уведомление ЮKassa")
    }
})

// Создать (или вернуть незавершённую) попытку оплаты онлайн-заказа
server.post("/orders/:id/payment", authenticated, async (req, res) => {
    try {
        const data = await createPaymentAttempt(req.user._id, Number(req.params.id))
        res.send({ error: null, data })
    } catch (e) {
        sendPaymentError(res, e, "Не удалось создать платёж")
    }
})

// Данные платежа для страницы оплаты
server.get("/payments/:id", authenticated, async (req, res) => {
    try {
        const data = await getPayment(req.user, Number(req.params.id))
        res.send({ error: null, data })
    } catch (e) {
        sendPaymentError(res, e, "Не удалось загрузить платёж")
    }
})

// Эмулятор платёжной формы: оплата тестовой картой
server.post("/payments/:id/pay", authenticated, async (req, res) => {
    try {
        const data = await payWithTestCard(req.user, Number(req.params.id), req.body)
        res.send({ error: null, data })
    } catch (e) {
        sendPaymentError(res, e, "Не удалось провести платёж")
    }
})

// Публичная страница акций: действующие промокоды без авторизации
server.get("/promo-codes/public", async (req, res) => {
    try {
        const data = await getPublicPromoCodes()
        res.send({ error: null, data })
    } catch (e) {
        res.status(500).send({ error: "Не удалось загрузить акции", data: null })
    }
})

// Промокоды: предварительная проверка кода и суммы на странице оформления
server.post("/promo-codes/validate", authenticated, promoValidateLimiter, async (req, res) => {
    try {
        const data = await validatePromoCode(req.body)
        res.send({ error: null, data })
    } catch (e) {
        if (e.status) res.status(e.status).send({ error: e.message, data: null })
        else res.status(500).send({ error: "Не удалось проверить промокод", data: null })
    }
})

// page Admin

// Ошибки админ-раздела: статус из ошибки (400/404/409), иначе 200 с текстом
const sendAdminError = (res, e) => {
    if (e.status) res.status(e.status).send({ error: e.message, data: null })
    else res.send({ error: e.message || "Unknown error", data: null })
}

server.get("/admin/:model", authenticated, hasRole([ROLES.ADMIN]), async (req, res) => {
    try {
        const { model } = req.params
        if (model == "users") {
            const users = await getUsers()
            res.send({error: null, data: users })
        } else if (model == "products") {
            const products = await getProductsNoPopulate()
            res.send({error: null, data: products})
        } else if (model == "categories") {
            const categories = await getCategories()
            res.send({error: null, data: categories})
        } else if (model == "orders") {
            const orders = await getAllOrders()
            res.send({ error: null, data: orders })
        } else if (model == "reviews") {
            const reviews = await getAllReviews()
            res.send({ error: null, data: reviews })
        } else if (model == "overview") {
            const dashboard = await getDashboard()
            res.send({ error: null, data: dashboard })
        } else if (model == "promo-codes") {
            const promoCodes = await getPromoCodes()
            res.send({ error: null, data: promoCodes })
        } else if (model == "email-templates") {
            const templates = await getEmailTemplates()
            res.send({ error: null, data: templates })
        } else if (model == "emails") {
            const emails = await getEmailLog()
            res.send({ error: null, data: emails })
        } else if (model == "collections") {
            res.send({ error: null, data: await getAllCollections() })
        } else {
            res.send({ error: "No data model", data: null })
        }
    } catch(e) {
        sendAdminError(res, e)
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
        } else if (model == "promo-codes") {
            const promoCodes = await addPromoCode(data)
            res.send({ error: null, data: promoCodes })
        } else if (model == "collections") {
            res.send({ error: null, data: await addCollection(data) })
        } else {
            res.send({ error: "No data model", data: null })
        }
    } catch(e) {
        sendAdminError(res, e)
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
            const orders = await updateOrderStatus(data._id, data.status, req.user)
            res.send({ error: null, data: orders })
        } else if (model == "promo-codes") {
            const promoCodes = await updatePromoCode(data)
            res.send({ error: null, data: promoCodes })
        } else if (model == "email-templates") {
            const templates = await updateEmailTemplate(data)
            res.send({ error: null, data: templates })
        } else if (model == "collections") {
            res.send({ error: null, data: await updateCollection(data) })
        } else if (model == "reviews") {
            res.send({ error: null, data: await replyToReview(data) })
        } else {
            res.send({ error: "No data model", data: null })
        }
    } catch(e) {
        sendAdminError(res, e)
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
        } else if (model == "reviews") {
            const reviews = await deleteReviewByAdmin(id)
            res.send({ error: null, data: reviews })
        } else if (model == "promo-codes") {
            const promoCodes = await deletePromoCode(id)
            res.send({ error: null, data: promoCodes })
        } else if (model == "collections") {
            res.send({ error: null, data: await deleteCollection(id) })
        } else {
            res.send({ error: "No data model", data: null })
        }
    } catch(e) {
        sendAdminError(res, e)
    }
})

// Запускает HTTP-сервер на указанном порту (0 — любой свободный, используется в тестах)
const start = async (listenPort = port) => {
    // Без валидного JWT_SECRET сессии небезопасны — сервер не стартует
    assertJwtConfigured()
    await pool.query("SELECT 1")
    return new Promise((resolve, reject) => {
        const httpServer = server.listen(listenPort, () => resolve(httpServer))
        httpServer.once("error", reject)
    })
}

if (require.main === module) {
    start()
        .then((httpServer) => {
            console.log("Connect PostgreSQL")
            console.log(`Server started on port: ${httpServer.address().port}`)
        })
        .catch((e) => {
            console.error("PostgreSQL connection error:", e.message)
            process.exit(1)
        })
}

module.exports = { server, start, pool }