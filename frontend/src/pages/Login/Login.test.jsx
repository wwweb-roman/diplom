import { describe, it, expect, vi, beforeEach } from "vitest"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { Route, Routes } from "react-router"
import { Login } from "./Login"
import { Registration } from "../Registration/Registration"
import { createTestStore, renderWithProviders } from "../../test/utils"

vi.mock("../../api", async (importOriginal) => {
    const actual = await importOriginal()
    return {
        ...actual,
        postAuth: vi.fn(),
        postRegistr: vi.fn(),
        getBasket: vi.fn(),
        getFavorites: vi.fn(),
        postLogout: vi.fn()
    }
})

import { postAuth, postRegistr, getBasket, getFavorites } from "../../api"

const renderAuth = (route = "/login") => {
    const store = createTestStore()
    const utils = renderWithProviders(
        <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/registration" element={<Registration />} />
            <Route path="/forgot-password" element={<div>Восстановление пароля</div>} />
            <Route path="/" element={<div>Каталог магазина</div>} />
            <Route path="/errors" element={<div>Страница ошибки</div>} />
        </Routes>,
        { store, route }
    )
    return { store, ...utils }
}

describe("Login page", () => {
    beforeEach(() => {
        localStorage.removeItem("savedLogins")
        postAuth.mockReset()
        postRegistr.mockReset()
        getBasket.mockReset()
        getFavorites.mockReset()
        getBasket.mockResolvedValue({ error: null, data: { _id: 1, user: 2, products: [] }, status: 200 })
        getFavorites.mockResolvedValue({ error: null, data: { ids: [3, 5], products: [] }, status: 200 })
    })

    it("shows inline validation errors for empty fields", async () => {
        const user = userEvent.setup()
        renderAuth()

        await user.click(screen.getByRole("button", { name: "Войти" }))

        expect(await screen.findByText("Заполните логин или e-mail")).toBeInTheDocument()
        expect(screen.getByText("Заполните пароль")).toBeInTheDocument()
        expect(postAuth).not.toHaveBeenCalled()
    })

    it("validates login or e-mail and password length", async () => {
        const user = userEvent.setup()
        renderAuth()

        await user.type(screen.getByLabelText("Логин или e-mail"), "ab!")
        await user.type(screen.getByLabelText("Пароль"), "1")
        await user.click(screen.getByRole("button", { name: "Войти" }))

        expect(await screen.findByText("Неверный логин или e-mail")).toBeInTheDocument()
        expect(screen.getByText("Пароль должен быть от 6 до 60 символов")).toBeInTheDocument()

        await user.clear(screen.getByLabelText("Логин или e-mail"))
        await user.type(screen.getByLabelText("Логин или e-mail"), "not-an-email@")
        await user.click(screen.getByRole("button", { name: "Войти" }))
        expect(await screen.findByText("Неверный логин или e-mail")).toBeInTheDocument()

        await user.clear(screen.getByLabelText("Логин или e-mail"))
        await user.type(screen.getByLabelText("Логин или e-mail"), "ab")
        await user.click(screen.getByRole("button", { name: "Войти" }))
        expect(await screen.findByText("Неверный логин или e-mail")).toBeInTheDocument()
        expect(postAuth).not.toHaveBeenCalled()
    })

    it("shows a friendly server error for invalid credentials", async () => {
        const user = userEvent.setup()
        postAuth.mockResolvedValue({ error: "Invalid login or password", data: null, status: 200 })
        const { store } = renderAuth()

        await user.type(screen.getByLabelText("Логин или e-mail"), "demo")
        await user.type(screen.getByLabelText("Пароль"), "wrongpass")
        await user.click(screen.getByRole("button", { name: "Войти" }))

        const alert = await screen.findByRole("alert")
        expect(alert).toHaveTextContent("Неверный логин или пароль")
        expect(postAuth).toHaveBeenCalledWith({ login: "demo", password: "wrongpass" })
        expect(store.getState().product.user).toBeNull()
        expect(localStorage.getItem("user")).toBeNull()
        expect(screen.getByText("Авторизация")).toBeInTheDocument()
    })

    it("shows a generic error when the server is unavailable", async () => {
        const user = userEvent.setup()
        postAuth.mockRejectedValue(new Error("network"))
        renderAuth()

        await user.type(screen.getByLabelText("Логин или e-mail"), "demo")
        await user.type(screen.getByLabelText("Пароль"), "demo123")
        await user.click(screen.getByRole("button", { name: "Войти" }))

        expect(await screen.findByRole("alert")).toHaveTextContent("Не удалось выполнить запрос. Попробуйте позже")
    })

    it("logs in, loads basket and favorites, stores user and navigates to catalog", async () => {
        const user = userEvent.setup()
        const demoUser = { _id: 2, name: "Демо", login: "demo", role: "2" }
        postAuth.mockResolvedValue({ error: null, data: demoUser, status: 200 })
        const { store } = renderAuth()

        await user.type(screen.getByLabelText("Логин или e-mail"), "demo")
        await user.type(screen.getByLabelText("Пароль"), "demo123")
        await user.click(screen.getByRole("button", { name: "Войти" }))

        expect(await screen.findByText("Каталог магазина")).toBeInTheDocument()
        await waitFor(() => expect(store.getState().product.user).toEqual(demoUser))
        expect(store.getState().product.basket).toEqual({ _id: 1, user: 2, products: [] })
        expect(store.getState().product.favorites).toEqual([3, 5])
        expect(JSON.parse(localStorage.getItem("user"))).toEqual(demoUser)
        expect(postAuth).toHaveBeenCalledWith({ login: "demo", password: "demo123" })
        expect(getBasket).toHaveBeenCalledWith(2)
        expect(getFavorites).toHaveBeenCalledTimes(1)
    })

    it("shows an error on the login form instead of the error page when the session cookie is not saved", async () => {
        const user = userEvent.setup()
        const demoUser = { _id: 2, name: "Демо", login: "demo", role: "2" }
        postAuth.mockResolvedValue({ error: null, data: demoUser, status: 200 })
        getBasket.mockResolvedValue({ error: "Unauthorized", data: null, status: 401 })
        const { store } = renderAuth()

        await user.type(screen.getByLabelText("Логин или e-mail"), "demo")
        await user.type(screen.getByLabelText("Пароль"), "demo123")
        await user.click(screen.getByRole("button", { name: "Войти" }))

        expect(await screen.findByRole("alert")).toHaveTextContent("Не удалось сохранить сессию. Попробуйте войти ещё раз")
        expect(screen.getByText("Авторизация")).toBeInTheDocument()
        expect(store.getState().product.user).toBeNull()
        expect(localStorage.getItem("user")).toBeNull()
    })

    it("logs in by e-mail and accepts a password with symbols", async () => {
        const user = userEvent.setup()
        const demoUser = { _id: 2, name: "Демо", login: "demo", email: "demo@shop.test", role: "2" }
        postAuth.mockResolvedValue({ error: null, data: demoUser, status: 200 })
        renderAuth()

        await user.type(screen.getByLabelText("Логин или e-mail"), "demo@shop.test")
        await user.type(screen.getByLabelText("Пароль"), "my!Pass#2026")
        await user.click(screen.getByRole("button", { name: "Войти" }))

        expect(await screen.findByText("Каталог магазина")).toBeInTheDocument()
        expect(postAuth).toHaveBeenCalledWith({ login: "demo@shop.test", password: "my!Pass#2026" })
    })

    it("shows and hides the password with the toggle button", async () => {
        const user = userEvent.setup()
        renderAuth()

        const passwordInput = screen.getByLabelText("Пароль")
        expect(passwordInput).toHaveAttribute("type", "password")

        await user.type(passwordInput, "secret1")
        await user.click(screen.getByRole("button", { name: "Показать пароль" }))
        expect(passwordInput).toHaveAttribute("type", "text")
        expect(screen.getByRole("button", { name: "Скрыть пароль" })).toBeInTheDocument()

        await user.click(screen.getByRole("button", { name: "Скрыть пароль" }))
        expect(passwordInput).toHaveAttribute("type", "password")
    })

    it("switches between login and registration forms", async () => {
        const user = userEvent.setup()
        renderAuth("/login")

        await user.click(screen.getByRole("button", { name: "Зарегистрироваться" }))

        expect(await screen.findByLabelText("Имя")).toBeInTheDocument()
        expect(screen.getByLabelText("E-mail")).toBeInTheDocument()
        expect(screen.getByText("Регистрация")).toBeInTheDocument()

        await user.click(screen.getByRole("button", { name: "Авторизоваться" }))

        expect(await screen.findByText("Авторизация")).toBeInTheDocument()
        expect(screen.queryByLabelText("Имя")).not.toBeInTheDocument()
        expect(screen.queryByLabelText("E-mail")).not.toBeInTheDocument()
    })

    it("navigates to the forgot password page from login", async () => {
        const user = userEvent.setup()
        renderAuth("/login")

        await user.click(screen.getByRole("button", { name: "Забыли пароль?" }))

        expect(await screen.findByText("Восстановление пароля")).toBeInTheDocument()
    })

    it("suggests saved logins on focus and remembers the login after a successful sign in", async () => {
        const user = userEvent.setup()
        const demoUser = { _id: 2, name: "Демо", login: "demo", role: "2" }
        localStorage.setItem("savedLogins", JSON.stringify(["anna", "demo"]))
        postAuth.mockResolvedValue({ error: null, data: demoUser, status: 200 })
        renderAuth()

        const loginInput = screen.getByRole("combobox", { name: "Логин или e-mail" })
        await user.click(loginInput)

        const listbox = screen.getByRole("listbox", { name: "Сохранённые логины" })
        expect(within(listbox).getAllByRole("option").map((option) => option.textContent)).toEqual(["anna", "demo"])

        await user.click(within(listbox).getByRole("option", { name: "demo" }))
        expect(loginInput).toHaveValue("demo")

        await user.type(screen.getByLabelText("Пароль"), "demo123")
        await user.click(screen.getByRole("button", { name: "Войти" }))
        await screen.findByText("Каталог магазина")

        expect(JSON.parse(localStorage.getItem("savedLogins"))).toEqual(["demo", "anna"])
    })
})

describe("Registration page", () => {
    beforeEach(() => {
        localStorage.removeItem("savedLogins")
        postRegistr.mockReset()
        getBasket.mockReset()
        getFavorites.mockReset()
        getBasket.mockResolvedValue({ error: null, data: { _id: 2, user: 4, products: [] }, status: 200 })
        getFavorites.mockResolvedValue({ error: null, data: { ids: [], products: [] }, status: 200 })
    })

    it("validates required registration fields", async () => {
        const user = userEvent.setup()
        renderAuth("/registration")

        await user.click(screen.getByRole("button", { name: "Зарегистрироваться" }))

        expect(await screen.findByText("Заполните имя")).toBeInTheDocument()
        expect(screen.getByText("Заполните логин")).toBeInTheDocument()
        expect(screen.getByText("Заполните e-mail")).toBeInTheDocument()
        expect(screen.getByText("Заполните пароль")).toBeInTheDocument()
        expect(postRegistr).not.toHaveBeenCalled()
    })

    it("registers a user with email and redirects to the catalog", async () => {
        const user = userEvent.setup()
        const newUser = { _id: 4, name: "Анна", login: "newuser", email: "anna@shop.test", role: "2" }
        postRegistr.mockResolvedValue({ error: null, data: newUser, status: 200 })
        const { store } = renderAuth("/registration")

        await user.type(screen.getByLabelText("Имя"), "Анна")
        await user.type(screen.getByLabelText("Логин"), "newuser")
        await user.type(screen.getByLabelText("E-mail"), "anna@shop.test")
        await user.type(screen.getByLabelText("Пароль"), "pass123")
        await user.click(screen.getByRole("button", { name: "Зарегистрироваться" }))

        expect(await screen.findByText("Каталог магазина")).toBeInTheDocument()
        await waitFor(() => expect(store.getState().product.user).toEqual(newUser))
        expect(postRegistr).toHaveBeenCalledWith({
            name: "Анна",
            login: "newuser",
            email: "anna@shop.test",
            password: "pass123"
        })
        expect(JSON.parse(localStorage.getItem("user"))).toEqual(newUser)
    })

    it("validates email format on registration", async () => {
        const user = userEvent.setup()
        renderAuth("/registration")

        await user.type(screen.getByLabelText("Имя"), "Анна")
        await user.type(screen.getByLabelText("Логин"), "newuser")
        await user.type(screen.getByLabelText("E-mail"), "not-an-email")
        await user.type(screen.getByLabelText("Пароль"), "pass123")
        await user.click(screen.getByRole("button", { name: "Зарегистрироваться" }))

        expect(await screen.findByText("Неверный e-mail")).toBeInTheDocument()
        expect(postRegistr).not.toHaveBeenCalled()
    })

    it("shows a friendly error when the login is already taken", async () => {
        const user = userEvent.setup()
        postRegistr.mockResolvedValue({ error: "Login already exists", data: null, status: 200 })
        renderAuth("/registration")

        await user.type(screen.getByLabelText("Имя"), "Анна")
        await user.type(screen.getByLabelText("Логин"), "demo")
        await user.type(screen.getByLabelText("E-mail"), "anna@shop.test")
        await user.type(screen.getByLabelText("Пароль"), "pass123")
        await user.click(screen.getByRole("button", { name: "Зарегистрироваться" }))

        expect(await screen.findByRole("alert")).toHaveTextContent("Пользователь с таким логином уже зарегистрирован")
        expect(screen.getByText("Регистрация")).toBeInTheDocument()
    })

    it("shows a friendly error when the email is already taken", async () => {
        const user = userEvent.setup()
        postRegistr.mockResolvedValue({ error: "Email already exists", data: null, status: 200 })
        renderAuth("/registration")

        await user.type(screen.getByLabelText("Имя"), "Анна")
        await user.type(screen.getByLabelText("Логин"), "newuser")
        await user.type(screen.getByLabelText("E-mail"), "demo@shop.test")
        await user.type(screen.getByLabelText("Пароль"), "pass123")
        await user.click(screen.getByRole("button", { name: "Зарегистрироваться" }))

        expect(await screen.findByRole("alert")).toHaveTextContent("Пользователь с таким e-mail уже зарегистрирован")
        expect(screen.getByText("Регистрация")).toBeInTheDocument()
    })

    it("requires a 6+ character password on registration and allows symbols", async () => {
        const user = userEvent.setup()
        renderAuth("/registration")

        const passwordInput = screen.getByLabelText("Пароль")
        await user.type(passwordInput, "12345")
        await user.click(screen.getByRole("button", { name: "Зарегистрироваться" }))
        expect(await screen.findByText("Пароль должен быть от 6 до 60 символов")).toBeInTheDocument()
        expect(postRegistr).not.toHaveBeenCalled()

        await user.clear(passwordInput)
        await user.type(passwordInput, "my!Pass")
        await user.type(screen.getByLabelText("Имя"), "Анна")
        await user.type(screen.getByLabelText("Логин"), "newuser")
        await user.type(screen.getByLabelText("E-mail"), "anna@shop.test")
        expect(passwordInput).toHaveValue("my!Pass")
    })

    it("suggests names and popular e-mail domains while registering", async () => {
        const user = userEvent.setup()
        renderAuth("/registration")

        const nameInput = screen.getByRole("combobox", { name: "Имя" })
        await user.type(nameInput, "Анн")
        const namesList = screen.getByRole("listbox", { name: "Имена" })
        await user.click(within(namesList).getByRole("option", { name: "Анна" }))
        expect(nameInput).toHaveValue("Анна")

        const emailInput = screen.getByRole("combobox", { name: "E-mail" })
        await user.type(emailInput, "anna")
        const domainsList = screen.getByRole("listbox", { name: "Домены e-mail" })
        await user.click(within(domainsList).getByRole("option", { name: /anna@yandex\.ru/ }))
        expect(emailInput).toHaveValue("anna@yandex.ru")
    })
})
