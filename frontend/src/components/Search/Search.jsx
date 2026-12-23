import styled from "styled-components"
import { useEffect, useRef, useState } from "react"
import { useDispatch, useSelector } from "react-redux"
import { useNavigate } from "react-router"
import SearchSVG from "../../assets/svg/search.svg?react"
import { selectorQueryText } from "../../selectors"
import { actionQueryText, actionSelectedCategory } from "../../actions"
import { getSearchSuggestions } from "../../api"
import { discountCalculation, formatPrice } from "../../utils"

const DEBOUNCE_MS = 250
const HISTORY_KEY = "searchHistory"
const MAX_HISTORY = 6
const EMPTY_SUGGESTIONS = { query: "", products: [], categories: [] }

const readHistory = () => {
    if (typeof window === "undefined") return []
    try {
        const parsed = JSON.parse(window.localStorage.getItem(HISTORY_KEY) || "[]")
        return Array.isArray(parsed)
            ? parsed.filter((item) => typeof item === "string" && item.trim()).slice(0, MAX_HISTORY)
            : []
    } catch {
        return []
    }
}

const persistHistory = (list) => {
    if (typeof window === "undefined") return
    try {
        window.localStorage.setItem(HISTORY_KEY, JSON.stringify(list))
    } catch {
        // localStorage может быть недоступен — история просто не сохранится
    }
}

const pluralizeProducts = (count) => {
    const mod10 = count % 10
    const mod100 = count % 100
    if (mod10 === 1 && mod100 !== 11) return `${count} товар`
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${count} товара`
    return `${count} товаров`
}

const SearchContainer = ({ className }) => {
    const dispatch = useDispatch()
    const navigate = useNavigate()
    const queryText = useSelector(selectorQueryText)

    const [isOpen, setIsOpen] = useState(false)
    const [suggestions, setSuggestions] = useState(EMPTY_SUGGESTIONS)
    const [isLoading, setIsLoading] = useState(false)
    const [history, setHistory] = useState(readHistory)
    const [activeIndex, setActiveIndex] = useState(-1)

    const rootRef = useRef(null)
    const inputRef = useRef(null)
    const requestSeq = useRef(0)

    const trimmedQuery = queryText.trim()
    const canSuggest = trimmedQuery.length >= 2
    const showSuggestions = isOpen && canSuggest
    const showHistory = isOpen && !canSuggest && history.length > 0
    const showDropdown = showSuggestions || showHistory

    const currentSuggestions = canSuggest && suggestions.query === trimmedQuery ? suggestions : EMPTY_SUGGESTIONS
    const products = currentSuggestions.products
    const categories = currentSuggestions.categories
    const loadingVisible = showSuggestions && (isLoading || suggestions.query !== trimmedQuery)
    const optionCount = canSuggest
        ? (loadingVisible ? 0 : products.length + categories.length)
        : (showHistory ? history.length : 0)

    // Подсказки запрашиваем с задержкой, отменяя устаревшие ответы
    useEffect(() => {
        const query = queryText.trim()
        if (query.length < 2) return undefined

        const seq = ++requestSeq.current
        const timer = setTimeout(() => {
            if (seq !== requestSeq.current) return
            setIsLoading(true)
            getSearchSuggestions(query)
                .then((result) => {
                    if (seq !== requestSeq.current) return
                    const data = !result.error && result.data ? result.data : EMPTY_SUGGESTIONS
                    setSuggestions({
                        query,
                        products: Array.isArray(data.products) ? data.products : [],
                        categories: Array.isArray(data.categories) ? data.categories : []
                    })
                })
                .catch(() => {
                    if (seq === requestSeq.current) setSuggestions({ query, products: [], categories: [] })
                })
                .finally(() => {
                    if (seq === requestSeq.current) setIsLoading(false)
                })
        }, DEBOUNCE_MS)

        return () => clearTimeout(timer)
    }, [queryText])

    // Клик вне поиска закрывает выпадающий список
    useEffect(() => {
        const handleOutsideClick = (event) => {
            if (rootRef.current && !rootRef.current.contains(event.target)) {
                setIsOpen(false)
                setActiveIndex(-1)
            }
        }
        document.addEventListener("mousedown", handleOutsideClick)
        return () => document.removeEventListener("mousedown", handleOutsideClick)
    }, [])

    const rememberQuery = (value) => {
        const term = value.trim()
        if (term.length < 2) return
        const current = readHistory()
        const next = [term, ...current.filter((item) => item.toLowerCase() !== term.toLowerCase())].slice(0, MAX_HISTORY)
        persistHistory(next)
        setHistory(next)
    }

    const closeDropdown = () => {
        setIsOpen(false)
        setActiveIndex(-1)
    }

    const handleChange = (event) => {
        dispatch(actionQueryText(event.target.value))
        setActiveIndex(-1)
        setIsOpen(true)
    }

    const handleFocus = () => {
        setHistory(readHistory())
        setIsOpen(true)
    }

    const handleSelectProduct = (product) => {
        rememberQuery(trimmedQuery)
        closeDropdown()
        inputRef.current?.blur()
        navigate(`/product/${product._id}`)
    }

    const handleSelectCategory = (category) => {
        rememberQuery(trimmedQuery)
        dispatch(actionSelectedCategory(category.title))
        dispatch(actionQueryText(""))
        closeDropdown()
        inputRef.current?.blur()
        navigate("/")
    }

    const handleSelectHistory = (term) => {
        dispatch(actionQueryText(term))
        rememberQuery(term)
        closeDropdown()
        inputRef.current?.blur()
    }

    const handleClearHistory = () => {
        persistHistory([])
        setHistory([])
        setActiveIndex(-1)
    }

    const handleKeyDown = (event) => {
        if (event.key === "Escape") {
            closeDropdown()
            return
        }
        if (!showDropdown) return

        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            if (optionCount === 0) return
            event.preventDefault()
            const step = event.key === "ArrowDown" ? 1 : -1
            setActiveIndex((previous) => {
                if (previous < 0) return event.key === "ArrowDown" ? 0 : optionCount - 1
                return (previous + step + optionCount) % optionCount
            })
            return
        }

        if (event.key === "Enter") {
            if (activeIndex >= 0 && activeIndex < optionCount) {
                event.preventDefault()
                if (canSuggest) {
                    if (activeIndex < products.length) {
                        handleSelectProduct(products[activeIndex])
                        return
                    }
                    const category = categories[activeIndex - products.length]
                    if (category) handleSelectCategory(category)
                } else {
                    const term = history[activeIndex]
                    if (term) handleSelectHistory(term)
                }
                return
            }
            if (canSuggest) {
                rememberQuery(trimmedQuery)
                closeDropdown()
                inputRef.current?.blur()
            }
        }
    }

    return (
        <div className={className} ref={rootRef}>
            <div className="search-box">
                <input
                    ref={inputRef}
                    className="input-search"
                    type="search"
                    placeholder="Поиск товаров"
                    aria-label="Поиск товаров"
                    role="combobox"
                    aria-expanded={showDropdown}
                    aria-controls="search-suggestions"
                    aria-autocomplete="list"
                    autoComplete="off"
                    value={queryText}
                    onChange={handleChange}
                    onFocus={handleFocus}
                    onKeyDown={handleKeyDown}
                />
                <SearchSVG aria-hidden="true" />
            </div>

            {showDropdown && (
                <div className="search-dropdown" id="search-suggestions" role="listbox" aria-label="Подсказки поиска">
                    {showSuggestions && (
                        loadingVisible ? (
                            <p className="suggest-note">Ищем подходящие товары…</p>
                        ) : products.length === 0 && categories.length === 0 ? (
                            <p className="suggest-note">Ничего не нашлось. Попробуйте изменить запрос.</p>
                        ) : (
                            <>
                                {products.length > 0 && (
                                    <div className="suggest-group">
                                        <p className="suggest-group-title">Товары</p>
                                        {products.map((product, index) => (
                                            <button
                                                key={product._id}
                                                type="button"
                                                role="option"
                                                aria-selected={activeIndex === index}
                                                className={activeIndex === index ? "suggest-item active" : "suggest-item"}
                                                onMouseEnter={() => setActiveIndex(index)}
                                                onClick={() => handleSelectProduct(product)}
                                            >
                                                <img className="suggest-thumb" src={product.image_url} alt="" loading="lazy" />
                                                <span className="suggest-info">
                                                    <span className="suggest-name">{product.title}</span>
                                                    {product.category?.name && (
                                                        <span className="suggest-meta">{product.category.name}</span>
                                                    )}
                                                </span>
                                                <span className="suggest-price">
                                                    {formatPrice(discountCalculation(product.price, product.discount))}
                                                </span>
                                            </button>
                                        ))}
                                    </div>
                                )}

                                {categories.length > 0 && (
                                    <div className="suggest-group">
                                        <p className="suggest-group-title">Категории</p>
                                        {categories.map((category, index) => {
                                            const optionIndex = products.length + index
                                            return (
                                                <button
                                                    key={category._id}
                                                    type="button"
                                                    role="option"
                                                    aria-selected={activeIndex === optionIndex}
                                                    className={activeIndex === optionIndex ? "suggest-item active" : "suggest-item"}
                                                    onMouseEnter={() => setActiveIndex(optionIndex)}
                                                    onClick={() => handleSelectCategory(category)}
                                                >
                                                    <span className="suggest-mark" aria-hidden="true">К</span>
                                                    <span className="suggest-info">
                                                        <span className="suggest-name">{category.name}</span>
                                                        <span className="suggest-meta">
                                                            {pluralizeProducts(category.products_count)}
                                                        </span>
                                                    </span>
                                                </button>
                                            )
                                        })}
                                    </div>
                                )}
                            </>
                        )
                    )}

                    {showHistory && (
                        <div className="suggest-group">
                            <div className="suggest-group-head">
                                <p className="suggest-group-title">История поиска</p>
                                <button type="button" className="clear-history" onClick={handleClearHistory}>
                                    Очистить
                                </button>
                            </div>
                            {history.map((term, index) => (
                                <button
                                    key={term}
                                    type="button"
                                    role="option"
                                    aria-selected={activeIndex === index}
                                    className={activeIndex === index ? "suggest-item active" : "suggest-item"}
                                    onMouseEnter={() => setActiveIndex(index)}
                                    onClick={() => handleSelectHistory(term)}
                                >
                                    <span className="suggest-mark history" aria-hidden="true">↺</span>
                                    <span className="suggest-name">{term}</span>
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            )}
        </div>
    )
}

export const Search = styled(SearchContainer)`
    position: relative;
    display: flex;
    width: 100%;
    max-width: 420px;
    min-width: 220px;

    .search-box {
        position: relative;
        width: 100%;
    }

    .input-search {
        width: 100%;
        height: 46px;
        padding: 0 52px 0 16px;
        border: 1px solid var(--border);
        border-radius: var(--radius-md);
        background-color: var(--surface);
        font-size: 15px;
        color: var(--ink);
        transition: border-color 0.15s ease, box-shadow 0.15s ease;
    }

    .input-search::placeholder {
        color: var(--muted);
    }

    .input-search::-webkit-search-cancel-button {
        cursor: pointer;
    }

    .input-search:focus {
        outline: 0;
        border-color: var(--accent);
        box-shadow: 0 0 0 3px rgba(14, 92, 68, 0.14);
    }

    .search-box svg {
        position: absolute;
        top: 6px;
        right: 6px;
        width: 34px;
        height: 34px;
        padding: 7px;
        border-radius: var(--radius-sm);
        background-color: var(--accent);
        fill: #fff;
        pointer-events: none;
    }

    .search-dropdown {
        position: absolute;
        top: calc(100% + 8px);
        left: 0;
        right: 0;
        z-index: 60;
        max-height: 440px;
        overflow-y: auto;
        padding: 8px;
        background-color: var(--surface);
        border: 1px solid var(--border);
        border-radius: 16px;
        box-shadow: var(--shadow-pop);
    }

    .suggest-group + .suggest-group {
        margin-top: 6px;
        padding-top: 6px;
        border-top: 1px solid var(--border);
    }

    .suggest-group-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding-right: 6px;
    }

    .suggest-group-title {
        padding: 4px 10px;
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.05em;
        text-transform: uppercase;
        color: var(--muted);
    }

    .clear-history {
        padding: 2px 6px;
        font-size: 12px;
        font-weight: 600;
        color: var(--accent);
        cursor: pointer;
    }

    .clear-history:hover {
        text-decoration: underline;
    }

    .suggest-item {
        width: 100%;
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 8px 10px;
        border-radius: 10px;
        text-align: left;
        cursor: pointer;
        transition: background-color 0.12s ease;
    }

    .suggest-item:hover,
    .suggest-item.active {
        background-color: var(--accent-tint);
    }

    .suggest-thumb {
        width: 42px;
        height: 42px;
        flex-shrink: 0;
        object-fit: contain;
        border: 1px solid var(--border);
        border-radius: 9px;
        background-color: #f4f7f3;
    }

    .suggest-mark {
        width: 34px;
        height: 34px;
        flex-shrink: 0;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border-radius: 9px;
        background-color: var(--accent-tint);
        color: var(--accent);
        font-size: 13px;
        font-weight: 700;
    }

    .suggest-mark.history {
        background-color: var(--surface-muted);
        color: var(--muted);
        font-size: 16px;
    }

    .suggest-info {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 1px;
    }

    .suggest-name {
        font-size: 14px;
        font-weight: 500;
        line-height: 1.35;
        color: var(--ink);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .suggest-meta {
        font-size: 12px;
        line-height: 1.3;
        color: var(--muted);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .suggest-price {
        flex-shrink: 0;
        font-size: 13px;
        font-weight: 600;
        color: var(--ink);
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
    }

    .suggest-note {
        padding: 12px 10px;
        font-size: 14px;
        line-height: 1.45;
        color: var(--muted);
    }

    @media (max-width: 640px) {
        max-width: none;
    }
`
