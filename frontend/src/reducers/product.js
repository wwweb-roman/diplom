const initialStateProduct = {
    listProducts: [],
    listCategories: [],
    selectedCategory: "all",
    selectedProduct: {},
    basket: {},
    favorites: [],
    globalError: "",
    user: null,
    adminData: null,
    showModalAdmin: false,
    activeEditableContent: null,
    limit_page: 30,
    query_text: "",
    page: 1,
    count_products: 0,
    sort: "popular",
    priceMin: "",
    priceMax: "",
    colors: [],
    inStock: false,
    discounted: false,
    ratingMin: null,
    facets: null,
    toasts: []
}

export const product = (state = initialStateProduct, action) => {
    switch (action.type) {
        // cases
        case "CREATE_PRODUCTS": {
            const { items, total, page } = action.payload
            // Если после смены фильтра/удаления товаров текущей страницы больше нет — поднимаемся на последнюю
            const totalPages = Math.max(1, Math.ceil(total / state.limit_page))
            return {
                ...state,
                listProducts: items,
                count_products: total,
                page: page ?? Math.min(state.page, totalPages)
            }
        }

        case "APPEND_PRODUCTS": {
            const { items, total, page } = action.payload
            // Лента бесконечной прокрутки: добавляем следующую порцию без дублей
            const existingIds = new Set(state.listProducts.map(product => product._id))
            const newItems = items.filter(product => !existingIds.has(product._id))
            return {
                ...state,
                listProducts: [...state.listProducts, ...newItems],
                count_products: total,
                page: page ?? state.page + 1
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

        case "SET_FAVORITES": {
            return {
                ...state,
                favorites: action.payload
            }
        }

        case "SET_USER": {
            return {
                ...state,
                user: action.payload,
                // при выходе/сбросе сессии очищаем корзину и избранное предыдущего пользователя
                basket: action.payload ? state.basket : {},
                favorites: action.payload ? state.favorites : []
            }
        }

        case "SET_SELECTED_CATEGORY": {
            return {
                ...state,
                selectedCategory: action.payload,
                page: 1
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
                query_text: action.payload,
                page: 1
            }
        }

        case "SET_COUNT_PRODUCTS": {
            return {
                ...state,
                count_products: action.payload
            }
        }

        case "SET_SORT": {
            return {
                ...state,
                sort: action.payload,
                page: 1
            }
        }

        case "SET_FILTERS": {
            return {
                ...state,
                ...action.payload,
                page: 1
            }
        }

        case "ADD_TOAST": {
            // Показываем не больше четырёх уведомлений одновременно
            return {
                ...state,
                toasts: [...state.toasts, action.payload].slice(-4)
            }
        }

        case "REMOVE_TOAST": {
            return {
                ...state,
                toasts: state.toasts.filter(toast => toast.id !== action.payload)
            }
        }

        case "SET_FACETS": {
            return {
                ...state,
                facets: action.payload
            }
        }

        case "RESET_FILTER": {
            return {
                ...state,
                selectedCategory: "all",
                query_text: "",
                page: 1,
                sort: "popular",
                priceMin: "",
                priceMax: "",
                colors: [],
                inStock: false,
                discounted: false,
                ratingMin: null
            }
        }

        default: 
            return state
    }
}