import { render } from "@testing-library/react"
import { Provider } from "react-redux"
import { MemoryRouter } from "react-router"
import { createStore, combineReducers } from "redux"
import { product } from "../reducers"

// Свежий Redux-стор для каждого теста с возможностью переопределить состояние
export const createTestStore = (overrides = {}) => {
    const initialState = { ...product(undefined, { type: "@@INIT" }), ...overrides }
    return createStore(combineReducers({ product }), { product: initialState })
}

// Рендер с Redux и MemoryRouter; routes — JSX с <Routes> для проверки навигации
export const renderWithProviders = (ui, { store = createTestStore(), route = "/" } = {}) => {
    const result = render(
        <Provider store={store}>
            <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
        </Provider>
    )
    return { store, ...result }
}
