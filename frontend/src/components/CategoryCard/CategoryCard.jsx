import { useDispatch, useSelector } from "react-redux"
import styled from "styled-components"
import { actionSelectedCategory } from "../../actions"
import { selectorSelectedCategory } from "../../selectors"

const CategoryCardContainer = ({ className, category }) => {

    const dispatch = useDispatch()
    const { name, title } = category
    const selectedCategory = useSelector(selectorSelectedCategory)

    return (
        <button
            type="button"
            className={className}
            aria-pressed={selectedCategory === title}
            onClick={() => dispatch(actionSelectedCategory(category.title))}
        >
            {name}
        </button>
    )
}

export const CategoryCard = styled(CategoryCardContainer)`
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
`
