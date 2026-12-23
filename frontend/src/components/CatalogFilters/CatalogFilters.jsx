import styled from "styled-components"
import { useEffect, useRef, useState } from "react"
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
// Пауза перед применением цены, пока пользователь тянет ползунок
const PRICE_COMMIT_DELAY_MS = 300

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

    const [priceDraft, setPriceDraft] = useState(null)
    const [showAllColors, setShowAllColors] = useState(false)
    const commitTimer = useRef(null)

    useEffect(() => () => {
        if (commitTimer.current) clearTimeout(commitTimer.current)
    }, [])

    const priceRange = facets?.price
    const boundsMin = priceRange && priceRange.min !== null && priceRange.min !== undefined ? Number(priceRange.min) : null
    const boundsMax = priceRange && priceRange.max !== null && priceRange.max !== undefined ? Number(priceRange.max) : null
    const hasBounds = boundsMin !== null && boundsMax !== null
        && Number.isFinite(boundsMin) && Number.isFinite(boundsMax) && boundsMax >= boundsMin

    const clampPrice = (value, fallback) => {
        const number = Number(value)
        if (!Number.isFinite(number)) return fallback
        if (!hasBounds) return number
        return Math.min(Math.max(number, boundsMin), boundsMax)
    }

    const stateMin = hasBounds
        ? clampPrice(toInputValue(priceMin) === "" ? boundsMin : priceMin, boundsMin)
        : 0
    const stateMax = hasBounds
        ? clampPrice(toInputValue(priceMax) === "" ? boundsMax : priceMax, boundsMax)
        : 0
    const currentMin = hasBounds ? clampPrice(priceDraft?.min ?? stateMin, boundsMin) : 0
    const currentMax = hasBounds ? clampPrice(priceDraft?.max ?? stateMax, boundsMax) : 0
    const rangeSize = hasBounds ? boundsMax - boundsMin : 0
    const minPercent = hasBounds && rangeSize > 0 ? ((currentMin - boundsMin) / rangeSize) * 100 : 0
    const maxPercent = hasBounds && rangeSize > 0 ? ((currentMax - boundsMin) / rangeSize) * 100 : 100

    const schedulePriceCommit = (nextMin, nextMax) => {
        if (!hasBounds) return
        const payloadMin = nextMin <= boundsMin ? "" : nextMin
        const payloadMax = nextMax >= boundsMax ? "" : nextMax
        if (commitTimer.current) clearTimeout(commitTimer.current)
        commitTimer.current = setTimeout(() => {
            commitTimer.current = null
            dispatch(actionFilters({ priceMin: payloadMin, priceMax: payloadMax }))
        }, PRICE_COMMIT_DELAY_MS)
    }

    const handleMinSlider = (event) => {
        if (!hasBounds) return
        const raw = Number(event.target.value)
        let nextMin = raw
        let nextMax = currentMax
        if (raw >= currentMax) {
            nextMin = raw
            nextMax = raw
        }
        setPriceDraft({ min: nextMin, max: nextMax })
        schedulePriceCommit(nextMin, nextMax)
    }

    const handleMaxSlider = (event) => {
        if (!hasBounds) return
        const raw = Number(event.target.value)
        let nextMin = currentMin
        let nextMax = raw
        if (raw <= currentMin) {
            nextMin = raw
            nextMax = raw
        }
        setPriceDraft({ min: nextMin, max: nextMax })
        schedulePriceCommit(nextMin, nextMax)
    }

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

    const handleToggleColor = (value) => {
        const nextColors = colors.includes(value)
            ? colors.filter(color => color !== value)
            : [...colors, value]
        dispatch(actionFilters({ colors: nextColors }))
    }

    return (
        <aside className={className} aria-label="Фильтры каталога">
            <h2>Фильтры</h2>

            <div className="filter-section">
                <h3>Цена, ₽</h3>
                {hasBounds ? (
                    <>
                        <div className="price-values">
                            <span className="price-value">{formatPrice(currentMin)}</span>
                            <span className="price-dash" aria-hidden="true">—</span>
                            <span className="price-value">{formatPrice(currentMax)}</span>
                        </div>
                        <div className="price-slider">
                            <div className="price-track" aria-hidden="true" />
                            <div
                                className="price-fill"
                                aria-hidden="true"
                                style={{ left: `${minPercent}%`, right: `${100 - maxPercent}%` }}
                            />
                            <input
                                type="range"
                                className="price-range price-range-min"
                                min={boundsMin}
                                max={boundsMax}
                                step={10}
                                value={currentMin}
                                onChange={handleMinSlider}
                                aria-label="Цена от"
                            />
                            <input
                                type="range"
                                className="price-range price-range-max"
                                min={boundsMin}
                                max={boundsMax}
                                step={10}
                                value={currentMax}
                                onChange={handleMaxSlider}
                                aria-label="Цена до"
                            />
                        </div>
                        <p className="price-hint">В каталоге: {formatPrice(boundsMin)} — {formatPrice(boundsMax)}</p>
                    </>
                ) : (
                    <p className="price-hint">Загрузка диапазона цен…</p>
                )}
            </div>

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

    .price-values {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 8px;
        font-variant-numeric: tabular-nums;
    }

    .price-value {
        font-size: 15px;
        font-weight: 700;
        letter-spacing: -0.01em;
        white-space: nowrap;
    }

    .price-dash {
        color: var(--muted);
        font-size: 13px;
    }

    .price-slider {
        position: relative;
        height: 24px;
        margin: 2px 0;
    }

    .price-track,
    .price-fill {
        position: absolute;
        top: 50%;
        height: 4px;
        transform: translateY(-50%);
        border-radius: 999px;
        pointer-events: none;
    }

    .price-track {
        left: 0;
        right: 0;
        background-color: var(--border-strong);
        opacity: 0.75;
    }

    .price-fill {
        background-color: var(--accent);
    }

    .price-range {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 24px;
        margin: 0;
        padding: 0;
        background: none;
        -webkit-appearance: none;
        appearance: none;
        pointer-events: none;
    }

    .price-range:focus {
        outline: 0;
    }

    .price-range::-webkit-slider-runnable-track {
        height: 24px;
        background: transparent;
        border: 0;
    }

    .price-range::-moz-range-track {
        height: 24px;
        background: transparent;
        border: 0;
    }

    .price-range::-webkit-slider-thumb {
        -webkit-appearance: none;
        appearance: none;
        pointer-events: auto;
        width: 18px;
        height: 18px;
        margin-top: 3px;
        border-radius: 50%;
        border: 2px solid var(--accent);
        background-color: #fff;
        box-shadow: 0 1px 4px rgba(22, 33, 29, 0.22);
        cursor: grab;
        transition: transform 0.12s ease, box-shadow 0.12s ease;
    }

    .price-range::-webkit-slider-thumb:hover {
        transform: scale(1.08);
        box-shadow: 0 2px 8px rgba(14, 92, 68, 0.35);
    }

    .price-range::-webkit-slider-thumb:active {
        cursor: grabbing;
    }

    .price-range::-moz-range-thumb {
        pointer-events: auto;
        width: 16px;
        height: 16px;
        border-radius: 50%;
        border: 2px solid var(--accent);
        background-color: #fff;
        box-shadow: 0 1px 4px rgba(22, 33, 29, 0.22);
        cursor: grab;
    }

    .price-range-min {
        z-index: 3;
    }

    .price-range-max {
        z-index: 4;
    }

    .price-range:focus-visible::-webkit-slider-thumb {
        box-shadow: 0 0 0 4px rgba(14, 92, 68, 0.18);
    }

    .price-hint {
        font-size: 12px;
        line-height: 1.4;
        color: var(--muted);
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

        .check-row {
            min-height: 34px;
            padding: 3px 0;
        }

        .colors-toggle {
            padding: 8px 0;
        }

        .reset-all {
            height: 44px;
        }
    }
`
