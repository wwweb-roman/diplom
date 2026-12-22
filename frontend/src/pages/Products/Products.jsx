import styled from "styled-components"
import { Search, SectionSorted, SectionCategory, ProductCard, Pagination, Loader } from "../../components"
import { getProducts } from "../../api"
import { useEffect, useRef } from "react"
import { useSelector } from "react-redux"
import { actionGlobalError, actionProducts } from "../../actions"
import { selectorLimitPage, selectorPage, selectorPriceFind, selectorProducts, selectorQueryText, selectorSelectedCategory } from "../../selectors"
import { useFetchData } from "../../hooks"

const SEARCH_DEBOUNCE_MS = 400

const ProductsContainer = ({ className }) => {
    const limit_page = useSelector(selectorLimitPage)
    const query_text = useSelector(selectorQueryText)
    const page = useSelector(selectorPage)
    const priceFind = useSelector(selectorPriceFind)
    const selectedCategory = useSelector(selectorSelectedCategory)
    const products = useSelector(selectorProducts)

    const { fetchData, isLoading } = useFetchData()
    const previousQuery = useRef(query_text)

    useEffect(() => {
        // Ввод в поиске дебаунсим, остальные фильтры (категория, сортировка, страница) применяем сразу
        const isSearchChanged = previousQuery.current !== query_text
        previousQuery.current = query_text
        const delay = isSearchChanged ? SEARCH_DEBOUNCE_MS : 0

        const timer = setTimeout(() => {
            fetchData(getProducts, actionGlobalError, actionProducts, [limit_page, query_text, page, priceFind, selectedCategory])
        }, delay)

        return () => clearTimeout(timer)
    }, [query_text, page, limit_page, priceFind, selectedCategory, fetchData])

    return (
        <div className={className}>
            <Search />
            <div className="block-category-products">
                <SectionCategory />
                <div className="block-sorted-products">
                    <SectionSorted />
                    <div className="products-list">
                        {isLoading ? <Loader /> :
                            products.length === 0 ? <h2 className="no-product">Товары не найдены</h2> :
                                <div className="block-products">
                                    {products.map(product => <ProductCard key={product._id} product={product} />)}
                                </div>}
                    </div>
                </div>
            </div>
            {!isLoading && <Pagination />}
        </div>
    )
}

export const Products = styled(ProductsContainer)`

    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 20px;
    position: relative;

    .no-product {
        width: 1066px;
    }

    .block-category-products {
        display: flex;
        // gap: 20px;
        justify-content: space-between;
    }

    .block-sorted-products {
        width: 80%;
        display: flex;
        flex-direction: column;
        gap: 20px;
    }

    .products-list {
        position: relative;
        min-height: 220px;
    }

    .block-products {
        display: flex;
        flex-direction: column;
        gap: 20px;
    }

`
