import styled from "styled-components"
import { useDispatch, useSelector } from "react-redux"
import { actionFilters, actionQueryText, actionResetFilter, actionSelectedCategory } from "../../actions"
import {
    selectorCategories,
    selectorColors,
    selectorDiscounted,
    selectorInStock,
    selectorPriceMax,
    selectorPriceMin,
    selectorQueryText,
    selectorRatingMin,
    selectorSelectedCategory
} from "../../selectors"
import { formatPrice } from "../../utils"

const toInputValue = (value) => (value === "" || value === null || value === undefined ? "" : String(value))

const CatalogActiveFiltersContainer = ({ className }) => {
    const dispatch = useDispatch()
    const selectedCategory = useSelector(selectorSelectedCategory)
    const queryText = useSelector(selectorQueryText)
    const priceMin = useSelector(selectorPriceMin)
    const priceMax = useSelector(selectorPriceMax)
    const colors = useSelector(selectorColors)
    const inStock = useSelector(selectorInStock)
    const discounted = useSelector(selectorDiscounted)
    const ratingMin = useSelector(selectorRatingMin)
    const categories = useSelector(selectorCategories)

    const categoryName = categories.find(category => category.title === selectedCategory)?.name || selectedCategory
    const chips = []

    if (selectedCategory !== "all") {
        chips.push({
            key: "category",
            label: `Категория: ${categoryName}`,
            onRemove: () => dispatch(actionSelectedCategory("all"))
        })
    }
    if (queryText.trim()) {
        chips.push({
            key: "query",
            label: `Поиск: «${queryText.trim()}»`,
            onRemove: () => dispatch(actionQueryText(""))
        })
    }
    colors.forEach(color => {
        chips.push({
            key: `color-${color}`,
            label: `Цвет: ${color}`,
            onRemove: () => dispatch(actionFilters({ colors: colors.filter(item => item !== color) }))
        })
    })
    if (toInputValue(priceMin) !== "" || toInputValue(priceMax) !== "") {
        const from = toInputValue(priceMin) !== "" ? `от ${formatPrice(priceMin)}` : ""
        const to = toInputValue(priceMax) !== "" ? `до ${formatPrice(priceMax)}` : ""
        chips.push({
            key: "price",
            label: `Цена: ${[from, to].filter(Boolean).join(" ")}`,
            onRemove: () => dispatch(actionFilters({ priceMin: "", priceMax: "" }))
        })
    }
    if (inStock) {
        chips.push({
            key: "stock",
            label: "В наличии",
            onRemove: () => dispatch(actionFilters({ inStock: false }))
        })
    }
    if (discounted) {
        chips.push({
            key: "discount",
            label: "Со скидкой",
            onRemove: () => dispatch(actionFilters({ discounted: false }))
        })
    }
    if (ratingMin) {
        chips.push({
            key: "rating",
            label: "Рейтинг 4★ и выше",
            onRemove: () => dispatch(actionFilters({ ratingMin: null }))
        })
    }

    if (chips.length === 0) return null

    return (
        <div className={className} role="group" aria-label="Активные фильтры">
            {chips.map(chip => (
                <span className="active-chip" key={chip.key}>
                    {chip.label}
                    <button
                        type="button"
                        onClick={chip.onRemove}
                        aria-label={`Убрать фильтр: ${chip.label}`}
                    >
                        ×
                    </button>
                </span>
            ))}
            <button type="button" className="clear-all" onClick={() => dispatch(actionResetFilter())}>
                Сбросить всё
            </button>
        </div>
    )
}

export const CatalogActiveFilters = styled(CatalogActiveFiltersContainer)`
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;

    .active-chip {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 6px 8px 6px 12px;
        border-radius: 999px;
        background-color: var(--accent-tint);
        color: var(--accent);
        font-size: 13px;
        font-weight: 600;
        line-height: 1.3;
    }

    .active-chip button {
        width: 20px;
        height: 20px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border-radius: 50%;
        color: inherit;
        font-size: 16px;
        line-height: 1;
        cursor: pointer;
        opacity: 0.7;
        transition: opacity 0.15s ease, background-color 0.15s ease;
    }

    .active-chip button:hover {
        opacity: 1;
        background-color: rgba(14, 92, 68, 0.12);
    }

    .clear-all {
        font-size: 13px;
        font-weight: 500;
        color: var(--muted);
        text-decoration: underline;
        cursor: pointer;
        transition: color 0.15s ease;
    }

    .clear-all:hover {
        color: var(--accent);
    }
`
