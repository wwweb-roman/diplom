import styled from "styled-components"
import { useEffect } from "react"
import { useSelector, useDispatch } from "react-redux"
import { CategoryCard } from "../CategoryCard/CategoryCard"
import { Button } from "../Button/Button"
import { getCategories } from "../../api"
import { actionCategories, actionGlobalError, actionResetFilter, actionSelectedCategory } from "../../actions"
import {
    selectorCategories,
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
import { useFetchData } from "../../hooks"

const toInputValue = (value) => (value === "" || value === null || value === undefined ? "" : String(value))

const SectionCategoryContainer = ({ className }) => {
    const dispatch = useDispatch()

    const { fetchData } = useFetchData()
    const categories = useSelector(selectorCategories)
    const selectedCategory = useSelector(selectorSelectedCategory)
    const facets = useSelector(selectorFacets)
    const colors = useSelector(selectorColors)
    const queryText = useSelector(selectorQueryText)
    const priceMin = useSelector(selectorPriceMin)
    const priceMax = useSelector(selectorPriceMax)
    const inStock = useSelector(selectorInStock)
    const discounted = useSelector(selectorDiscounted)
    const ratingMin = useSelector(selectorRatingMin)

    const hasActiveFilters = selectedCategory !== "all"
        || queryText.trim() !== ""
        || toInputValue(priceMin) !== ""
        || toInputValue(priceMax) !== ""
        || colors.length > 0
        || inStock
        || discounted
        || ratingMin !== null
    const totalCount = facets?.categories
        ? facets.categories.reduce((sum, category) => sum + category.count, 0)
        : null

    useEffect(() => {
        if (!categories.length) {
            fetchData(getCategories, actionGlobalError, actionCategories)
        }
    }, [categories.length, fetchData])

    const handleClickResetFilter = () => {
        dispatch(actionResetFilter())
    }

    return (
        <div className={className}>
            <div className="chips" role="group" aria-label="Категории товаров">
                <button
                    type="button"
                    className="chip"
                    aria-pressed={selectedCategory === "all"}
                    onClick={() => dispatch(actionSelectedCategory("all"))}
                >
                    Все
                    {totalCount !== null && <span className="chip-count">{totalCount}</span>}
                </button>
                {categories.map(category => <CategoryCard key={category._id} category={category} />)}
            </div>
            {hasActiveFilters && (
                <Button className="reset-btn" onClick={handleClickResetFilter}>Сбросить фильтры</Button>
            )}
        </div>
    )
}

export const SectionCategory = styled(SectionCategoryContainer)`
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 12px;

    .chips {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
    }

    .chip {
        padding: 8px 16px;
        border-radius: 999px;
        border: 1px solid var(--border);
        background-color: var(--surface);
        color: var(--ink);
        font-size: 14px;
        font-weight: 500;
        line-height: 1.3;
        cursor: pointer;
        transition: border-color 0.15s ease, background-color 0.15s ease, color 0.15s ease;

        &:hover {
            border-color: var(--ink);
        }

        &[aria-pressed="true"] {
            background-color: var(--ink);
            border-color: var(--ink);
            color: #fff;
        }
    }

    .chip-count {
        margin-left: 6px;
        font-size: 12px;
        opacity: 0.65;
        font-variant-numeric: tabular-nums;
    }

    .reset-btn {
        padding: 6px 10px;
        border: 0;
        background: transparent;
        color: var(--muted);
        font-size: 14px;
        font-weight: 500;
    }

    .reset-btn:hover {
        opacity: 1;
        color: var(--accent);
        background: transparent;
    }

    @media (max-width: 640px) {
        .chips {
            flex-wrap: nowrap;
            width: calc(100% + 32px);
            margin: 0 -16px;
            padding: 0 16px 4px;
            overflow-x: auto;
            scroll-snap-type: x proximity;
            scroll-padding-left: 16px;
            -webkit-overflow-scrolling: touch;
            scrollbar-width: none;
        }

        .chips::-webkit-scrollbar {
            display: none;
        }

        .chips > button {
            flex: 0 0 auto;
            white-space: nowrap;
            scroll-snap-align: start;
        }
    }
`
