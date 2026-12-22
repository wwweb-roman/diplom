import styled from "styled-components"
import { useDispatch, useSelector } from "react-redux"
import { actionPage } from "../../actions"
import { selectorCountProducts, selectorLimitPage, selectorPage } from "../../selectors"

const PaginationContainer = ({ className }) => {
    const page = useSelector(selectorPage)
    const limit_page = useSelector(selectorLimitPage)
    const count_products = useSelector(selectorCountProducts)
    const dispatch = useDispatch()

    const totalPages = Math.ceil(count_products / limit_page)

    if (totalPages <= 1) {
        return null
    }

    const pageNumbers = Array.from({ length: totalPages }, (_, index) => index + 1)

    return (
        <nav className={className} aria-label="Страницы каталога">
            <div className="pagination-block">
                {pageNumbers.map(pageNumber => (
                    <button
                        type="button"
                        key={pageNumber}
                        onClick={() => dispatch(actionPage(pageNumber))}
                        className="page"
                        aria-label={`Страница ${pageNumber}`}
                        aria-current={page === pageNumber ? "page" : undefined}
                    >
                        {pageNumber}
                    </button>
                ))}
            </div>
        </nav>
    )
}

export const Pagination = styled(PaginationContainer)`
    width: 100%;
    display: flex;
    justify-content: center;
    padding: 12px 0 8px;

    .pagination-block {
        display: flex;
        gap: 8px;
    }

    .page {
        min-width: 40px;
        height: 40px;
        padding: 0 10px;
        display: inline-flex;
        justify-content: center;
        align-items: center;
        border-radius: 12px;
        border: 1px solid var(--border);
        background-color: var(--surface);
        color: var(--ink);
        font-size: 15px;
        font-weight: 500;
        cursor: pointer;
        transition: border-color 0.15s ease, background-color 0.15s ease, color 0.15s ease;
    }

    .page:hover {
        border-color: var(--ink);
    }

    .page[aria-current="page"] {
        background-color: var(--accent);
        border-color: var(--accent);
        color: #fff;
        font-weight: 600;
    }
`
