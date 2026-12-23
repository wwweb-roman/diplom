import styled from "styled-components"
import { useState } from "react"
import { useDispatch, useSelector } from "react-redux"
import { actionFilters, actionResetFilter } from "../../actions"
import {
    selectorColors,
    selectorDiscounted,
    selectorFacets,
    selectorInStock,
    selectorPriceMax,
    selectorPriceMin,
    selectorQueryText,
    selectorRatingMin,
    selectorSelectedCategory
} from "../../selectors"
import { formatPrice } from "../../utils"

const toInputValue = (value) => (value === "" || value === null || value === undefined ? "" : String(value))

// Сколько цветов показываем в панели по умолчанию, остальные — по кнопке «Показать все цвета»
const VISIBLE_COLORS = 5

const CatalogFiltersContainer = ({ className }) => {
    const dispatch = useDispatch()
    const facets = useSelector(selectorFacets)
    const priceMin = useSelector(selectorPriceMin)
    const priceMax = useSelector(selectorPriceMax)
    const colors = useSelector(selectorColors)
    const inStock = useSelector(selectorInStock)
    const discounted = useSelector(selectorDiscounted)
    const ratingMin = useSelector(selectorRatingMin)
    const selectedCategory = useSelector(selectorSelectedCategory)
    const queryText = useSelector(selectorQueryText)

    const [priceFrom, setPriceFrom] = useState(() => toInputValue(priceMin))
    const [priceTo, setPriceTo] = useState(() => toInputValue(priceMax))
    const [showAllColors, setShowAllColors] = useState(false)

    const allColors = facets?.colors || []
    const hiddenColorsCount = Math.max(0, allColors.length - VISIBLE_COLORS)
    // Выбранные цвета остаются видимыми, даже если свёрнутый список их скрывает
    const visibleColors = showAllColors || hiddenColorsCount === 0
        ? allColors
        : allColors.filter((color, index) => index < VISIBLE_COLORS || colors.includes(color.value))

    const hasActiveFilters = selectedCategory !== "all"
        || queryText.trim() !== ""
        || toInputValue(priceMin) !== ""
        || toInputValue(priceMax) !== ""
        || colors.length > 0
        || inStock
        || discounted
        || ratingMin !== null

    const handlePriceChange = (setter) => (event) => {
        setter(event.target.value.replace(/\D/g, "").slice(0, 9))
    }

    const handleApplyPrice = (event) => {
        event.preventDefault()
        let min = priceFrom === "" ? "" : Number(priceFrom)
        let max = priceTo === "" ? "" : Number(priceTo)
        if (min !== "" && max !== "" && min > max) {
            [min, max] = [max, min]
        }
        dispatch(actionFilters({ priceMin: min, priceMax: max }))
    }

    const handleToggleColor = (value) => {
        const nextColors = colors.includes(value)
            ? colors.filter(color => color !== value)
            : [...colors, value]
        dispatch(actionFilters({ colors: nextColors }))
    }

    const priceRange = facets?.price

    return (
        <aside className={className} aria-label="Фильтры каталога">
            <h2>Фильтры</h2>

            <form className="filter-section" onSubmit={handleApplyPrice}>
                <h3>Цена, ₽</h3>
                <div className="price-inputs">
                    <input
                        type="text"
                        inputMode="numeric"
                        placeholder="от"
                        aria-label="Цена от"
                        value={priceFrom}
                        onChange={handlePriceChange(setPriceFrom)}
                    />
                    <span aria-hidden="true">—</span>
                    <input
                        type="text"
                        inputMode="numeric"
                        placeholder="до"
                        aria-label="Цена до"
                        value={priceTo}
                        onChange={handlePriceChange(setPriceTo)}
                    />
                </div>
                {priceRange && priceRange.min !== null && priceRange.max !== null && (
                    <p className="price-hint">В каталоге: {formatPrice(priceRange.min)} — {formatPrice(priceRange.max)}</p>
                )}
                <button type="submit" className="price-apply">Применить</button>
            </form>

            {allColors.length > 0 && (
                <div className="filter-section">
                    <h3>Цвет</h3>
                    <div className="options" role="group" aria-label="Цвет">
                        {visibleColors.map(color => (
                            <label className="check-row" key={color.value}>
                                <input
                                    type="checkbox"
                                    checked={colors.includes(color.value)}
                                    onChange={() => handleToggleColor(color.value)}
                                />
                                <span className="check-label color-label">{color.value}</span>
                                <span className="check-count">{color.count}</span>
                            </label>
                        ))}
                    </div>
                    {hiddenColorsCount > 0 && (
                        <button
                            type="button"
                            className="colors-toggle"
                            aria-expanded={showAllColors}
                            onClick={() => setShowAllColors(value => !value)}
                        >
                            {showAllColors ? "Свернуть цвета" : `Показать все цвета (${allColors.length})`}
                        </button>
                    )}
                </div>
            )}

            <div className="filter-section">
                <h3>Наличие и скидка</h3>
                <div className="options">
                    <label className="check-row">
                        <input
                            type="checkbox"
                            checked={inStock}
                            onChange={(event) => dispatch(actionFilters({ inStock: event.target.checked }))}
                        />
                        <span className="check-label">Только в наличии</span>
                        {facets?.stock && <span className="check-count">{facets.stock.in_stock}</span>}
                    </label>
                    <label className="check-row">
                        <input
                            type="checkbox"
                            checked={discounted}
                            onChange={(event) => dispatch(actionFilters({ discounted: event.target.checked }))}
                        />
                        <span className="check-label">Только со скидкой</span>
                        {facets?.discount && <span className="check-count">{facets.discount.with_discount}</span>}
                    </label>
                </div>
            </div>

            <div className="filter-section">
                <h3>Рейтинг</h3>
                <div className="options">
                    <label className="check-row">
                        <input
                            type="checkbox"
                            checked={ratingMin === 4}
                            onChange={(event) => dispatch(actionFilters({ ratingMin: event.target.checked ? 4 : null }))}
                        />
                        <span className="check-label">4★ и выше</span>
                        {facets?.rating && <span className="check-count">{facets.rating.four_plus}</span>}
                    </label>
                </div>
            </div>

            {hasActiveFilters && (
                <button type="button" className="reset-all" onClick={() => dispatch(actionResetFilter())}>
                    Сбросить фильтры
                </button>
            )}
        </aside>
    )
}

export const CatalogFilters = styled(CatalogFiltersContainer)`
    position: sticky;
    top: 88px;
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding: 18px;
    background-color: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius-lg);

    h2 {
        font-size: 18px;
        font-weight: 700;
        letter-spacing: -0.01em;
    }

    h3 {
        font-size: 14px;
        font-weight: 700;
    }

    .filter-section {
        display: flex;
        flex-direction: column;
        gap: 10px;
        padding-top: 14px;
        border-top: 1px solid var(--border);
    }

    .price-inputs {
        display: flex;
        align-items: center;
        gap: 6px;
    }

    .price-inputs span {
        color: var(--muted);
        font-size: 13px;
    }

    .price-inputs input {
        width: 100%;
        min-width: 0;
        height: 40px;
        padding: 0 10px;
        border: 1px solid var(--border-strong);
        border-radius: var(--radius-sm);
        background-color: #fff;
        color: var(--ink);
        font-size: 14px;
        font-variant-numeric: tabular-nums;
        transition: border-color 0.15s ease, box-shadow 0.15s ease;
    }

    .price-inputs input::placeholder {
        color: var(--muted);
        opacity: 0.75;
    }

    .price-inputs input:focus {
        outline: 0;
        border-color: var(--accent);
        box-shadow: 0 0 0 3px rgba(14, 92, 68, 0.14);
    }

    .price-hint {
        font-size: 12px;
        line-height: 1.4;
        color: var(--muted);
    }

    .price-apply {
        height: 38px;
        border: 1px solid var(--border-strong);
        border-radius: 10px;
        background-color: var(--surface);
        color: var(--ink);
        font-size: 14px;
        font-weight: 600;
        cursor: pointer;
        transition: border-color 0.15s ease, background-color 0.15s ease;
    }

    .price-apply:hover {
        border-color: var(--ink);
        background-color: var(--surface-muted);
    }

    .options {
        display: flex;
        flex-direction: column;
        gap: 8px;
    }

    .check-row {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 14px;
        line-height: 1.35;
        cursor: pointer;
    }

    .check-row input[type="checkbox"] {
        width: 17px;
        height: 17px;
        flex-shrink: 0;
        accent-color: var(--accent);
        cursor: pointer;
    }

    .color-label::first-letter {
        text-transform: uppercase;
    }

    .check-count {
        margin-left: auto;
        padding: 1px 8px;
        border-radius: 999px;
        background-color: var(--surface-muted);
        color: var(--muted);
        font-size: 12px;
        line-height: 1.6;
        font-variant-numeric: tabular-nums;
    }

    .colors-toggle {
        align-self: flex-start;
        padding: 2px 0;
        color: var(--accent);
        font-size: 13px;
        font-weight: 600;
        line-height: 1.4;
        cursor: pointer;
        transition: color 0.15s ease;
    }

    .colors-toggle:hover {
        color: var(--accent-hover);
        text-decoration: underline;
    }

    .reset-all {
        height: 40px;
        border: 1px solid var(--border-strong);
        border-radius: 10px;
        background-color: var(--surface);
        color: var(--ink);
        font-size: 14px;
        font-weight: 600;
        cursor: pointer;
        transition: border-color 0.15s ease, background-color 0.15s ease;
    }

    .reset-all:hover {
        border-color: var(--ink);
        background-color: var(--surface-muted);
    }

    @media (max-width: 900px) {
        position: static;
    }
`
