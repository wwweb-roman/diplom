const initialStateProduct = {
    listProducts: [],
    listCategories: [],
    selectedCategory: "all",
    selectedProduct: {},
    statusProductOnBasket: false,
    basket: {},
    globalError: "",
    user: null,
    adminData: null,
    showModalAdmin: false,
    activeEditableContent: null,
    limit_page: 4,
    query_text: "",
    page: 1,
    count_products: 4,
    priceFind: "more", // cheaper

}

export const product = (state = initialStateProduct, action) => {
    switch (action.type) {
        // cases
        case "CREATE_PRODUCTS": {
            return {
                ...state,
                listProducts: action.payload
            }
        }

        case "CREATE_PRODUCT": {
            return {
                ...state,
                selectedProduct: action.payload
            }
        }

        case "CREATE_CATEGORIES": {
            return {
                ...state,
                listCategories: action.payload
            }
        }

        case "CREATE_BASKET": {
            return {
                ...state,
                basket: action.payload
            }
        }

        case "SET_GLOBAL_ERROR": {
            return {
                ...state,
                globalError: action.payload
            }
        }

        case "SET_USER": {
            return {
                ...state,
                user: action.payload,
                // при выходе/сбросе сессии очищаем корзину предыдущего пользователя
                basket: action.payload ? state.basket : {}
            }
        }

        case "SET_SELECTED_CATEGORY": {
            return {
                ...state,
                selectedCategory: action.payload
            }
        }

        case "SET_ADMIN_DATA": {
            return {
                ...state,
                adminData: action.payload
            }
        }

        case "SET_SHOW_MODAL_ADMIN": {
            return {
                ...state,
                showModalAdmin: action.payload
            }
        }

        case "SET_ACTIVE_EDITABLE_CONTENT": {
            return {
                ...state,
                activeEditableContent: action.payload
            }
        }

        case "SET_LIMIT_PAGE": {
            return {
                ...state,
                limit_page: action.payload
            }
        }

        case "SET_QUERY_TEXT": {
            return {
                ...state,
                query_text: action.payload
            }
        }

        case "SET_PAGE": {
            return {
                ...state,
                page: action.payload
            }
        }

        case "SET_COUNT_PRODUCTS": {
            return {
                ...state,
                count_products: action.payload
            }
        }

        case "SET_PRICE_FIND": {
            return  {
                ...state,
                priceFind: action.payload
            }
        }

        case "RESET_FILTER": {
            return {
                ...state,
                selectedCategory: "all",
                query_text: "",
                page: 1,
                priceFind: "more", // cheaper
            }
        }

        default: 
            return state
    }
}