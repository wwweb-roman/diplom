import { useDispatch, useSelector } from "react-redux"
import styled from "styled-components"
import { actionSort } from "../../actions"
import { selectorSort } from "../../selectors"

const SORT_OPTIONS = [
    { value: "popular", label: "Популярные" },
    { value: "rating", label: "По рейтингу" },
    { value: "new", label: "Новинки" },
    { value: "price_asc", label: "Сначала дешёвые" },
    { value: "price_desc", label: "Сначала дорогие" },
    { value: "discount", label: "По размеру скидки" }
]

const SectionSortedContainer = ({ className }) => {
    const dispatch = useDispatch()
    const sort = useSelector(selectorSort)

    return (
        <div className={className}>
            <label htmlFor="catalog-sort">Сортировка</label>
            <select
                id="catalog-sort"
                value={sort}
                onChange={(event) => dispatch(actionSort(event.target.value))}
            >
                {SORT_OPTIONS.map(option => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                ))}
            </select>
        </div>
    )
}

export const SectionSorted = styled(SectionSortedContainer)`
    display: flex;
    align-items: center;
    gap: 10px;

    label {
        font-size: 14px;
        color: var(--muted);
        white-space: nowrap;
    }

    select {
        height: 42px;
        padding: 0 12px 0 14px;
        border: 1px solid var(--border);
        border-radius: var(--radius-md);
        background-color: var(--surface);
        color: var(--ink);
        font-size: 14px;
        font-weight: 500;
        cursor: pointer;
        transition: border-color 0.15s ease, box-shadow 0.15s ease;
    }

    select:hover {
        border-color: var(--ink);
    }

    select:focus {
        outline: 0;
        border-color: var(--accent);
        box-shadow: 0 0 0 3px rgba(14, 92, 68, 0.14);
    }
`
