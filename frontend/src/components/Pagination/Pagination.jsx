import { useEffect } from "react"
import styled from "styled-components"
import { Loader } from "../Loader/Loader"
import {useDispatch, useSelector} from "react-redux"
import { getCountProducts } from "../../api"
import { actionGlobalError, actionCountProducts, actionPage } from "../../actions"
import { selectorCountProducts, selectorLimitPage, selectorPage } from "../../selectors"
import { useFetchData } from "../../hooks"

const PaginationContainer = ({ className }) => {
    const page = useSelector(selectorPage)
    const limit_page = useSelector(selectorLimitPage)
    const dispatch = useDispatch()
    const count_products = Math.round(useSelector(selectorCountProducts) / limit_page)
    const { fetchData, isLoading } = useFetchData()
    console.log("count_products", count_products, page, limit_page)
    const pageNumbers = Array.from({ length: count_products }, (_, i) => i + 1) || [];

    useEffect(() => {
        fetchData(getCountProducts, actionGlobalError, actionCountProducts )
    }, [])

    return (
        <div className={className}>
            {isLoading ? <Loader/> : <div className="pagination-block">
                {pageNumbers.map((element, index) => <p onClick={() => dispatch(actionPage(element))} className={page == element ? "active page" : "page"}>{element}</p>)}
            </div>}
            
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
    }

    .active {
        border-bottom: 1px solid black;
    }
  
`