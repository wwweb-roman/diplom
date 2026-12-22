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
        <div className={className}>
            <div className="pagination-block">
                {pageNumbers.map(pageNumber => (
                    <button
                        type="button"
                        key={pageNumber}
                        onClick={() => dispatch(actionPage(pageNumber))}
                        className={page === pageNumber ? "active page" : "page"}
                    >
                        {pageNumber}
                    </button>
                ))}
            </div>
        </div>
    )
}

export const Pagination = styled(PaginationContainer)`
    width: 100%;
    display: flex;
    justify-content: center;
    padding: 40px;

    .pagination-block {
        display: flex;
        gap: 10px;
    }

    .page {
        display: flex;
        justify-content: center;
        align-items: center;
        width: 30px;
        height: 30px;
        cursor: pointer;
        border: 0;
        padding: 0;
        background: transparent;
        font-family: inherit;
        font-size: 16px;
        color: inherit;
    }

    .active {
        border-bottom: 1px solid black;
        font-weight: 600;
    }
`
