import styled from "styled-components"
import { Search, SectionSorted, SectionCategory, ProductCard, Pagination } from "../../components"
import { getProducts } from "../../api"
import { useEffect, useState, useRef } from "react"
import { useDispatch, useSelector } from "react-redux"
import { actionGlobalError, actionPage, actionProducts } from "../../actions"
import { selectorCategories, selectorGlobalError, selectorLimitPage, selectorPage, selectorPriceFind, selectorProducts, selectorQueryText, selectorSelectedCategory } from "../../selectors"
import { Loader } from "../../components"
import { useNavigate } from "react-router"
import { useFetchData } from "../../hooks"

const ProductsContainer = ({ className }) => {
    const dispatch = useDispatch()
    const navigate = useNavigate()
    const limit_page = useSelector(selectorLimitPage)
    const query_text = useSelector(selectorQueryText)
    const page = useSelector(selectorPage)
    const priceFind = useSelector(selectorPriceFind)
    const inputRef = useRef(null)
    const isFirstRender = useRef(true)
    const products = useSelector(selectorProducts)
    const selectedCategory = useSelector(selectorSelectedCategory)

    const { fetchData, isLoading } = useFetchData()

    useEffect(() => {
        let timer = 0;

        if (isFirstRender.current) {
            isFirstRender.current = false;
            fetchData(getProducts, actionGlobalError, actionProducts, [limit_page, query_text, page, priceFind, selectedCategory]);
            return;
        }
        timer = setTimeout(() => {
            fetchData(getProducts, actionGlobalError, actionProducts, [limit_page, query_text, page, priceFind, selectedCategory])
        }, 1000);

        return () => {
            if (timer) {
                clearTimeout(timer);
            }
        };
    }, [query_text, page, limit_page, priceFind, selectedCategory])

    useEffect(() => {
        if (!isLoading && inputRef.current) {
            inputRef.current.focus();
        }
    }, [isLoading])

    return (
        <div className={className}>
            {isLoading ? <Loader /> : <>
                <Search inputRef={inputRef} />
                <div className="block-category-products">
                    <SectionCategory />
                    <div className="block-sorted-products">
                        <SectionSorted />
                        {!Object.keys(products).length ? <h2 className="no-product">Товары не найдены</h2> :
                            <div className="block-products">
                                {products.map(product => <ProductCard key={product._id} product={product} />)}
                            </div>}
                    </div>
                </div>
                <Pagination />

            </>}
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

    .block-products {
        display: flex;
        flex-direction: column;
        gap: 20px;
    }



`