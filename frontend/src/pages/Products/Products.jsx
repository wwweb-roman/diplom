import styled from "styled-components"
import { Search, SectionSorted, SectionCategory, ProductCard, Pagination, Loader } from "../../components"
import { getProducts } from "../../api"
import { useEffect, useRef } from "react"
import { useSelector } from "react-redux"
import { actionGlobalError, actionProducts } from "../../actions"
import { selectorCountProducts, selectorLimitPage, selectorPage, selectorPriceFind, selectorProducts, selectorQueryText, selectorSelectedCategory } from "../../selectors"
import { useFetchData } from "../../hooks"

const SEARCH_DEBOUNCE_MS = 400

const pluralizeProducts = (count) => {
    const mod10 = count % 10
    const mod100 = count % 100
    if (mod10 === 1 && mod100 !== 11) return `${count} товар`
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${count} товара`
    return `${count} товаров`
}

const ProductsContainer = ({ className }) => {
    const limit_page = useSelector(selectorLimitPage)
    const query_text = useSelector(selectorQueryText)
    const page = useSelector(selectorPage)
    const priceFind = useSelector(selectorPriceFind)
    const selectedCategory = useSelector(selectorSelectedCategory)
    const products = useSelector(selectorProducts)
    const countProducts = useSelector(selectorCountProducts)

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
            <div className="catalog-head">
                <div>
                    <h1>Каталог</h1>
                    <p className="count">{pluralizeProducts(countProducts)}</p>
                </div>
                <Search />
            </div>

            <SectionCategory />

            <div className="toolbar">
                <SectionSorted />
            </div>

            <div className="products-list">
                {isLoading ? <Loader /> :
                    products.length === 0 ? (
                        <div className="empty">
                            <h2>Товары не найдены</h2>
                            <p>Попробуйте изменить запрос или сбросить фильтры.</p>
                        </div>
                    ) : (
                        <div className="block-products">
                            {products.map(product => <ProductCard key={product._id} product={product} />)}
                        </div>
                    )}
            </div>

            {!isLoading && <Pagination />}
        </div>
    )
}

export const Products = styled(ProductsContainer)`
    width: 100%;
    max-width: var(--container);
    margin: 0 auto;
    padding: 28px 24px 64px;
    display: flex;
    flex-direction: column;
    gap: 20px;

    .catalog-head {
        display: flex;
        align-items: flex-end;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 16px 24px;
    }

    h1 {
        font-size: 34px;
        font-weight: 800;
        letter-spacing: -0.02em;
        line-height: 1.1;
    }

    .count {
        margin-top: 6px;
        font-size: 14px;
        color: var(--muted);
    }

    .toolbar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 12px;
    }

    .products-list {
        position: relative;
        min-height: 260px;
    }

    .block-products {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 20px;
    }

    .empty {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 8px;
        padding: 56px 20px;
        text-align: center;
        background-color: var(--surface);
        border: 1px dashed var(--border-strong);
        border-radius: var(--radius-lg);
    }

    .empty h2 {
        font-size: 20px;
        font-weight: 700;
    }

    .empty p {
        font-size: 15px;
        color: var(--muted);
    }

    @media (max-width: 1000px) {
        .block-products {
            grid-template-columns: repeat(2, minmax(0, 1fr));
        }
    }

    @media (max-width: 640px) {
        padding: 20px 16px 48px;
        gap: 16px;

        h1 {
            font-size: 28px;
        }

        .block-products {
            grid-template-columns: 1fr;
            gap: 16px;
        }
    }
`
