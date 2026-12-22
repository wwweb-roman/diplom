import { createStore, combineReducers, applyMiddleware, compose } from "redux"
import { thunk } from "redux-thunk"
import { product } from "./reducers"

const reducers = combineReducers({
    product
})

// Redux DevTools подключаем только в режиме разработки
const composeEnhancers = import.meta.env.DEV
    ? (window.__REDUX_DEVTOOLS_EXTENSION_COMPOSE__ || compose)
    : compose

export const store = createStore(reducers, composeEnhancers(applyMiddleware(thunk)))
