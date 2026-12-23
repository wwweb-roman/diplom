import styled from "styled-components"
import { Search, SectionSorted, SectionCategory, CatalogFilters, CatalogActiveFilters, ProductCard, Loader, RecentlyViewed, CollectionsShowcase } from "../../components"
import { getProducts, getProductFacets } from "../../api"
import { useCallback, useEffect, useRef, useState } from "react"
import { useDispatch, useSelector } from "react-redux"
import { useSearchParams } from "react-router"
import {
    actionAppendProducts,
    actionFacets,
    actionFilters,
    actionProducts,
    actionQueryText,
    actionResetFilter,
    actionSelectedCategory,
    actionSort
} from "../../actions"
import { buildCatalogSearch, parseCatalogSearch } from "../../utils"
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

const SEARCH_DEBOUNCE_MS = 400
// Каталог подгружает товары порциями по 30 штук при прокрутке
const BATCH_SIZE = 30

const pluralizeProducts = (count) => {
    const mod10 = count % 10
    const mod100 = count % 100
    if (mod10 === 1 && mod100 !== 11) return `${count} товар`
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${count} товара`
    return `${count} товаров`
}

const ProductsContainer = ({ className }) => {
    const dispatch = useDispatch()
    const limit_page = Math.max(useSelector(selectorLimitPage), BATCH_SIZE)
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

    const [searchParams, setSearchParams] = useSearchParams()
    const initialSearchRef = useRef(searchParams.toString())

    const [isUrlReady, setIsUrlReady] = useState(false)
    const [filtersOpen, setFiltersOpen] = useState(false)
    const [isLoading, setIsLoading] = useState(true)
    const [isLoadingMore, setIsLoadingMore] = useState(false)
    const [loadError, setLoadError] = useState("")
    const [loadMoreError, setLoadMoreError] = useState("")

    const previousQuery = useRef(query_text)
    const requestSeq = useRef(0)
    const loadMoreButtonRef = useRef(null)

    const hasMore = products.length < countProducts

    const getFilterParams = useCallback(() => ({
        query_text,
        selected_category: selectedCategory,
        price_min: priceMin,
        price_max: priceMax,
        color: colors,
        in_stock: inStock,
        discounted,
        rating_min: ratingMin
    }), [query_text, selectedCategory, priceMin, priceMax, colors, inStock, discounted, ratingMin])

    const loadFirstPage = useCallback(async () => {
        const seq = ++requestSeq.current
        const filters = getFilterParams()

        setIsLoading(true)
        setIsLoadingMore(false)
        setLoadError("")
        setLoadMoreError("")

        // Фасеты считаются под все активные фильтры — каждый фасет игнорирует только свой фильтр
        getProductFacets(filters)
            .then((result) => {
                if (seq === requestSeq.current && !result.error && result.data) {
                    dispatch(actionFacets(result.data))
                }
            })
            .catch(() => {})

        try {
            const result = await getProducts({ ...filters, limit_page, page: 1, sort })
            if (seq !== requestSeq.current) return

            if (result.error) {
                setLoadError(result.error)
                return
            }

            dispatch(actionProducts({ items: result.data.items, total: result.data.total, page: 1 }))
        } catch {
            if (seq === requestSeq.current) setLoadError("Не удалось загрузить товары")
        } finally {
            if (seq === requestSeq.current) setIsLoading(false)
        }
    }, [getFilterParams, limit_page, sort, dispatch])

    // При открытии каталога восстанавливаем фильтры из URL (ссылкой на подборку можно поделиться)
    useEffect(() => {
        const parsed = parseCatalogSearch(initialSearchRef.current)

        dispatch(actionResetFilter())
        if (parsed.sort !== "popular") dispatch(actionSort(parsed.sort))
        if (parsed.selectedCategory !== "all") dispatch(actionSelectedCategory(parsed.selectedCategory))
        if (parsed.query_text !== "") dispatch(actionQueryText(parsed.query_text))
        previousQuery.current = parsed.query_text

        const filterPayload = {}
        if (parsed.priceMin !== "") filterPayload.priceMin = Number(parsed.priceMin)
        if (parsed.priceMax !== "") filterPayload.priceMax = Number(parsed.priceMax)
        if (parsed.colors.length > 0) filterPayload.colors = parsed.colors
        if (parsed.inStock) filterPayload.inStock = true
        if (parsed.discounted) filterPayload.discounted = true
        if (parsed.ratingMin !== null) filterPayload.ratingMin = parsed.ratingMin
        if (Object.keys(filterPayload).length > 0) dispatch(actionFilters(filterPayload))

        // Даём Redux применить фильтры из URL и только затем запускаем первую загрузку каталога
        const timer = setTimeout(() => setIsUrlReady(true), 0)
        return () => clearTimeout(timer)
    }, [dispatch])

    // Первая порция: при вводе в поиске — с задержкой, остальные фильтры применяем сразу
    useEffect(() => {
        if (!isUrlReady) return undefined

        const isSearchChanged = previousQuery.current !== query_text
        previousQuery.current = query_text
        const delay = isSearchChanged ? SEARCH_DEBOUNCE_MS : 0

        const timer = setTimeout(() => {
            loadFirstPage()
        }, delay)

        return () => clearTimeout(timer)
    }, [isUrlReady, query_text, loadFirstPage])

    const loadMore = useCallback(async () => {
        if (isLoading || isLoadingMore || !hasMore) return

        const seq = requestSeq.current
        const nextPage = page + 1
        const filters = getFilterParams()

        setIsLoadingMore(true)
        setLoadMoreError("")

        try {
            const result = await getProducts({ ...filters, limit_page, page: nextPage, sort })
            if (seq !== requestSeq.current) return

            if (result.error) {
                setLoadMoreError(result.error)
                return
            }

            dispatch(actionAppendProducts({ items: result.data.items, total: result.data.total, page: nextPage }))
        } catch {
            if (seq === requestSeq.current) setLoadMoreError("Не удалось загрузить товары")
        } finally {
            if (seq === requestSeq.current) setIsLoadingMore(false)
        }
    }, [isLoading, isLoadingMore, hasMore, page, getFilterParams, limit_page, sort, dispatch])

    // Догрузка следующей порции, когда кнопка «Показать ещё» приближается к области просмотра
    useEffect(() => {
        if (!hasMore || isLoading || isLoadingMore || loadMoreError) return

        const node = loadMoreButtonRef.current
        if (!node || typeof IntersectionObserver === "undefined") return

        const observer = new IntersectionObserver((entries) => {
            if (entries.some(entry => entry.isIntersecting)) {
                loadMore()
            }
        }, { rootMargin: "300px 0px" })

        observer.observe(node)
        return () => observer.disconnect()
    }, [hasMore, isLoading, isLoadingMore, loadMoreError, products.length, loadMore])

    const filtersKey = [selectedCategory, query_text, priceMin, priceMax, colors.join(","), inStock, discounted, ratingMin, sort].join("|")
    const previousFiltersKey = useRef(filtersKey)

    // Смена фильтров или сортировки возвращает пользователя к началу ленты
    useEffect(() => {
        if (previousFiltersKey.current !== filtersKey) {
            previousFiltersKey.current = filtersKey
            if (window.scrollY > 0) window.scrollTo(0, 0)
        }
    }, [filtersKey])

    // Актуальные фильтры и сортировку пишем в URL (replace, чтобы не засорять историю браузера)
    useEffect(() => {
        if (!isUrlReady) return
        const nextParams = buildCatalogSearch({
            selectedCategory,
            query_text,
            sort,
            priceMin,
            priceMax,
            colors,
            inStock,
            discounted,
            ratingMin
        })
        if (nextParams.toString() !== searchParams.toString()) {
            setSearchParams(nextParams, { replace: true })
        }
    }, [
        isUrlReady,
        filtersKey,
        searchParams,
        setSearchParams,
        selectedCategory,
        query_text,
        sort,
        priceMin,
        priceMax,
        colors,
        inStock,
        discounted,
        ratingMin
    ])

    // Панель фильтров перемонтируем только при внешнем изменении цены (сброс, чип фильтра),
    // чтобы локальные поля цены синхронизировались со стором, но выбор цвета не сворачивал список цветов
    const priceKey = [priceMin, priceMax].join("|")

    const activeFiltersCount = [
        selectedCategory !== "all",
        query_text.trim() !== "",
        priceMin !== "" || priceMax !== "",
        colors.length > 0,
        inStock,
        discounted,
        ratingMin !== null
    ].filter(Boolean).length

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

            <CollectionsShowcase />

            <CatalogActiveFilters />

            <RecentlyViewed />

            <div className="catalog-layout">
                <button
                    type="button"
                    className="filters-toggle"
                    onClick={() => setFiltersOpen((value) => !value)}
                    aria-expanded={filtersOpen}
                    aria-controls="catalog-filters"
                >
                    <span className="filters-toggle-label">
                        Фильтры
                        {activeFiltersCount > 0 && <span className="filters-count">{activeFiltersCount}</span>}
                    </span>
                    <span className="filters-toggle-action">{filtersOpen ? "Скрыть" : "Показать"}</span>
                </button>

                <div id="catalog-filters" className={filtersOpen ? "filters-wrap open" : "filters-wrap"}>
                    <CatalogFilters key={priceKey} />
                </div>

                <div className="catalog-main">
                    <div className="toolbar">
                        <SectionSorted />
                    </div>

                    <div className="products-list">
                        {isLoading ? <Loader /> :
                            loadError ? (
                                <div className="empty">
                                    <h2>Не удалось загрузить товары</h2>
                                    <p role="alert">{loadError}</p>
                                    <button type="button" className="reset-link" onClick={loadFirstPage}>
                                        Повторить
                                    </button>
                                </div>
                            ) : products.length === 0 ? (
                                <div className="empty">
                                    <h2>Товары не найдены</h2>
                                    <p>Попробуйте изменить запрос или сбросить фильтры.</p>
                                    <button type="button" className="reset-link" onClick={() => dispatch(actionResetFilter())}>
                                        Сбросить фильтры
                                    </button>
                                </div>
                            ) : (
                                <>
                                    <div className="block-products">
                                        {products.map(product => <ProductCard key={product._id} product={product} />)}
                                    </div>

                                    <div className="load-more">
                                        {loadMoreError ? (
                                            <div className="load-more-error">
                                                <p role="alert">{loadMoreError}</p>
                                                <button
                                                    type="button"
                                                    className="load-more-btn"
                                                    onClick={loadMore}
                                                    disabled={isLoadingMore}
                                                >
                                                    Повторить
                                                </button>
                                            </div>
                                        ) : hasMore ? (
                                            <button
                                                type="button"
                                                ref={loadMoreButtonRef}
                                                className="load-more-btn"
                                                onClick={loadMore}
                                                disabled={isLoadingMore}
                                            >
                                                {isLoadingMore ? "Загружаем ещё…" : "Показать ещё"}
                                            </button>
                                        ) : null}

                                        <p className="loaded-info">Показано {products.length} из {countProducts}</p>
                                    </div>
                                </>
                            )}
                    </div>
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

    .filters-toggle {
        display: none;
    }

    .filters-wrap {
        min-width: 0;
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

    .load-more {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 10px;
        padding: 22px 0 4px;
    }

    .load-more-btn {
        min-width: 220px;
        height: 44px;
        padding: 0 22px;
        border: 1px solid var(--border-strong);
        border-radius: 12px;
        background-color: var(--surface);
        color: var(--ink);
        font-size: 15px;
        font-weight: 600;
        cursor: pointer;
        transition: border-color 0.15s ease, background-color 0.15s ease;
    }

    .load-more-btn:hover:not(:disabled) {
        border-color: var(--ink);
        background-color: var(--surface-muted);
    }

    .load-more-btn:disabled {
        opacity: 0.65;
        cursor: default;
    }

    .load-more-error {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        justify-content: center;
        gap: 12px;
    }

    .load-more-error p {
        font-size: 14px;
        color: var(--danger);
    }

    .loaded-info {
        font-size: 13px;
        color: var(--muted);
        font-variant-numeric: tabular-nums;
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
            gap: 12px;
        }

        .filters-toggle {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            width: 100%;
            min-height: 46px;
            padding: 0 14px;
            border: 1px solid var(--border);
            border-radius: var(--radius-md);
            background-color: var(--surface);
            color: var(--ink);
            font-size: 15px;
            font-weight: 600;
            cursor: pointer;
            transition: border-color 0.15s ease;
        }

        .filters-toggle:hover {
            border-color: var(--border-strong);
        }

        .filters-toggle-label {
            display: inline-flex;
            align-items: center;
            gap: 8px;
        }

        .filters-count {
            min-width: 22px;
            height: 22px;
            padding: 0 6px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            border-radius: 999px;
            background-color: var(--accent);
            color: #fff;
            font-size: 12px;
            font-weight: 700;
            font-variant-numeric: tabular-nums;
        }

        .filters-toggle-action {
            font-size: 13px;
            font-weight: 600;
            color: var(--accent);
        }

        .filters-wrap {
            display: none;
        }

        .filters-wrap.open {
            display: block;
        }

        /* Заголовок «Фильтры» уже есть на кнопке-переключателе — в раскрытой панели он лишний */
        .filters-wrap > aside > h2 {
            display: none;
        }

        .toolbar {
            justify-content: space-between;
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
