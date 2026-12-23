import styled from "styled-components"
import { Search, SectionSorted, SectionCategory, CatalogFilters, CatalogActiveFilters, ProductCard, Pagination, Loader } from "../../components"
import { getProducts, getProductFacets } from "../../api"
import { useEffect, useRef } from "react"
import { useDispatch, useSelector } from "react-redux"
import { actionFacets, actionGlobalError, actionProducts, actionResetFilter } from "../../actions"
import {
    selectorColors,
    selectorCountProducts,
    selectorDiscounted,
    selectorInStock,
    selectorLimitPage,
    selectorPage,
    selectorPriceMax,
    selectorPriceMin,
    selectorProducts,
    selectorQueryText,
    selectorRatingMin,
    selectorSelectedCategory,
    selectorSort
} from "../../selectors"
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
    const dispatch = useDispatch()
    const limit_page = useSelector(selectorLimitPage)
    const query_text = useSelector(selectorQueryText)
    const page = useSelector(selectorPage)
    const sort = useSelector(selectorSort)
    const selectedCategory = useSelector(selectorSelectedCategory)
    const priceMin = useSelector(selectorPriceMin)
    const priceMax = useSelector(selectorPriceMax)
    const colors = useSelector(selectorColors)
    const inStock = useSelector(selectorInStock)
    const discounted = useSelector(selectorDiscounted)
    const ratingMin = useSelector(selectorRatingMin)
    const products = useSelector(selectorProducts)
    const countProducts = useSelector(selectorCountProducts)

    const { fetchData, isLoading } = useFetchData()
    const previousQuery = useRef(query_text)

    useEffect(() => {
        // Ввод в поиске дебаунсим, остальные фильтры (категория, сортировка, страница) применяем сразу
        const isSearchChanged = previousQuery.current !== query_text
        previousQuery.current = query_text
        const delay = isSearchChanged ? SEARCH_DEBOUNCE_MS : 0
        let cancelled = false

        const timer = setTimeout(() => {
            const filterParams = {
                query_text,
                selected_category: selectedCategory,
                price_min: priceMin,
                price_max: priceMax,
                color: colors,
                in_stock: inStock,
                discounted,
                rating_min: ratingMin
            }

            fetchData(getProducts, actionGlobalError, actionProducts, [{
                ...filterParams,
                limit_page,
                page,
                sort
            }])

            // Фасеты считаются под все активные фильтры — каждый фасет игнорирует только свой фильтр
            getProductFacets(filterParams)
                .then((result) => {
                    if (!cancelled && !result.error && result.data) {
                        dispatch(actionFacets(result.data))
                    }
                })
                .catch(() => {})
        }, delay)

        return () => {
            cancelled = true
            clearTimeout(timer)
        }
    }, [query_text, page, limit_page, sort, selectedCategory, priceMin, priceMax, colors, inStock, discounted, ratingMin, fetchData, dispatch])

    // При любом изменении фильтров перемонтируем панель, чтобы локальные поля цены синхронизировались со стором
    const filtersKey = [selectedCategory, query_text, priceMin, priceMax, colors.join(","), inStock, discounted, ratingMin].join("|")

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

            <CatalogActiveFilters />

            <div className="catalog-layout">
                <CatalogFilters key={filtersKey} />

                <div className="catalog-main">
                    <div className="toolbar">
                        <SectionSorted />
                    </div>

                    <div className="products-list">
                        {isLoading ? <Loader /> :
                            products.length === 0 ? (
                                <div className="empty">
                                    <h2>Товары не найдены</h2>
                                    <p>Попробуйте изменить запрос или сбросить фильтры.</p>
                                    <button type="button" className="reset-link" onClick={() => dispatch(actionResetFilter())}>
                                        Сбросить фильтры
                                    </button>
                                </div>
                            ) : (
                                <div className="block-products">
                                    {products.map(product => <ProductCard key={product._id} product={product} />)}
                                </div>
                            )}
                    </div>

                    {!isLoading && <Pagination />}
                </div>
            </div>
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

    .catalog-layout {
        display: grid;
        grid-template-columns: 264px minmax(0, 1fr);
        gap: 24px;
        align-items: start;
    }

    .catalog-main {
        display: flex;
        flex-direction: column;
        gap: 16px;
        min-width: 0;
    }

    .toolbar {
        display: flex;
        align-items: center;
        justify-content: flex-end;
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

    .reset-link {
        height: 40px;
        margin-top: 4px;
        padding: 0 16px;
        border: 1px solid var(--border-strong);
        border-radius: 10px;
        background-color: var(--surface);
        color: var(--ink);
        font-size: 14px;
        font-weight: 600;
        cursor: pointer;
        transition: border-color 0.15s ease, background-color 0.15s ease;
    }

    .reset-link:hover {
        border-color: var(--ink);
        background-color: var(--surface-muted);
    }

    @media (max-width: 1100px) {
        .block-products {
            grid-template-columns: repeat(2, minmax(0, 1fr));
        }
    }

    @media (max-width: 900px) {
        .catalog-layout {
            grid-template-columns: 1fr;
        }

        .toolbar {
            justify-content: flex-start;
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
