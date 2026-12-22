import styled from "styled-components"
import SearchSVG from "../../assets/svg/search.svg?react"
import { useDispatch, useSelector } from "react-redux"
import { selectorQueryText } from "../../selectors"
import { actionQueryText } from "../../actions"

const SearchContainer = ({ className }) => {

    const dispatch = useDispatch()
    const queryText = useSelector(selectorQueryText)
    const handleChange = ({ target }) => {
        dispatch(actionQueryText(target.value))
    }

    return (
        <div className={className}>
            <input className="input-search" type="search" placeholder="Поиск товаров" aria-label="Поиск товаров" value={queryText} onChange={handleChange} />
            <SearchSVG aria-hidden="true" />
        </div>
    )
}

export const Search = styled(SearchContainer)`
    position: relative;
    display: flex;
    width: 100%;
    max-width: 420px;
    min-width: 220px;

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

    svg {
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
`
