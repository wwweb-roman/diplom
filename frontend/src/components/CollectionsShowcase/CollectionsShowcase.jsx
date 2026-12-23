import styled from "styled-components"
import { useEffect, useId, useState } from "react"
import { useDispatch } from "react-redux"
import { getCollections } from "../../api"
import { actionFilters, actionResetFilter, actionSort } from "../../actions"

const pluralizeProducts = (count) => {
    const mod10 = count % 10
    const mod100 = count % 100
    if (mod10 === 1 && mod100 !== 11) return `${count} товар`
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${count} товара`
    return `${count} товаров`
}

// Подборки-баннеры на главной: клик применяет правило подборки к каталогу
const CollectionsShowcaseContainer = ({ className }) => {
    const dispatch = useDispatch()
    const titleId = useId()
    const [collections, setCollections] = useState([])

    useEffect(() => {
        let cancelled = false
        getCollections()
            .then((result) => {
                if (cancelled) return
                if (!result.error && Array.isArray(result.data)) setCollections(result.data)
            })
            .catch(() => {})
        return () => { cancelled = true }
    }, [])

    const handleSelect = (collection) => {
        dispatch(actionResetFilter())

        if (collection.rule === "new") {
            dispatch(actionSort("new"))
        } else if (collection.rule === "discounted") {
            dispatch(actionFilters({ discounted: true }))
            dispatch(actionSort("discount"))
        } else if (collection.rule === "price_max") {
            dispatch(actionFilters({ priceMax: collection.filter_value }))
            dispatch(actionSort("price_asc"))
        } else {
            dispatch(actionSort("popular"))
        }

        // Прокручиваем к результатам каталога, когда фильтры уже применились
        window.setTimeout(() => {
            document.querySelector(".catalog-layout")?.scrollIntoView?.({ behavior: "smooth", block: "start" })
        }, 0)
    }

    if (collections.length === 0) return null

    return (
        <section className={className} aria-labelledby={titleId}>
            <div className="collections-head">
                <h2 id={titleId}>Подборки</h2>
                <p>Готовые идеи для покупок</p>
            </div>

            <div className="collections-grid">
                {collections.map((collection) => (
                    <button
                        key={collection._id}
                        type="button"
                        className={`collection-card theme-${collection.rule}`}
                        onClick={() => handleSelect(collection)}
                        aria-label={`Подборка: ${collection.title}`}
                    >
                        <div className="collection-top">
                            {collection.badge_text && <span className="collection-badge">{collection.badge_text}</span>}
                            <span className="collection-count">{pluralizeProducts(collection.products_count)}</span>
                        </div>

                        <h3>{collection.title}</h3>
                        {collection.subtitle && <p className="collection-subtitle">{collection.subtitle}</p>}

                        <div className="collection-bottom">
                            <div className="collection-previews" aria-hidden="true">
                                {(collection.preview_products || []).map((product) => (
                                    <img key={product._id} src={product.image_url} alt="" loading="lazy" />
                                ))}
                            </div>
                            <span className="collection-action">
                                Смотреть <span aria-hidden="true">→</span>
                            </span>
                        </div>
                    </button>
                ))}
            </div>
        </section>
    )
}

export const CollectionsShowcase = styled(CollectionsShowcaseContainer)`
    display: flex;
    flex-direction: column;
    gap: 12px;

    .collections-head {
        display: flex;
        align-items: baseline;
        gap: 12px;
    }

    .collections-head h2 {
        font-size: 24px;
        font-weight: 800;
        letter-spacing: -0.015em;
        line-height: 1.2;
    }

    .collections-head p {
        font-size: 13px;
        color: var(--muted);
    }

    .collections-grid {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 16px;
    }

    .collection-card {
        --card-ink: var(--ink);
        --card-muted: var(--muted);
        --card-badge-bg: var(--accent);
        --card-badge-ink: #fff;
        --card-thumb-border: #fff;
        --card-thumb-bg: #fff;

        position: relative;
        display: flex;
        flex-direction: column;
        gap: 6px;
        min-height: 196px;
        padding: 18px;
        border-radius: var(--radius-lg);
        border: 1px solid var(--border);
        text-align: left;
        color: var(--card-ink);
        cursor: pointer;
        overflow: hidden;
        transition: transform 0.18s ease, box-shadow 0.18s ease;
    }

    .collection-card:hover {
        transform: translateY(-2px);
        box-shadow: var(--shadow-card);
    }

    .theme-hit {
        background: linear-gradient(135deg, #0e5c44 0%, #15755a 100%);
        border-color: transparent;
        --card-ink: #fff;
        --card-muted: rgba(255, 255, 255, 0.78);
        --card-badge-bg: var(--highlight);
        --card-badge-ink: var(--highlight-ink);
        --card-thumb-border: rgba(255, 255, 255, 0.7);
    }

    .theme-new {
        background: linear-gradient(135deg, #ffe27a 0%, #ffd447 100%);
        border-color: transparent;
        --card-ink: #2b2400;
        --card-muted: rgba(43, 36, 0, 0.72);
        --card-badge-bg: #16211d;
        --card-badge-ink: #fff;
        --card-thumb-border: rgba(43, 36, 0, 0.12);
    }

    .theme-discounted {
        background: linear-gradient(135deg, #fbe7e5 0%, #f6d2cf 100%);
        border-color: transparent;
        --card-ink: #4a1a17;
        --card-muted: rgba(74, 26, 23, 0.72);
        --card-badge-bg: var(--favorite);
        --card-badge-ink: #fff;
        --card-thumb-border: rgba(196, 58, 47, 0.16);
    }

    .theme-price_max {
        background: linear-gradient(135deg, #e7f2ed 0%, #cfe5db 100%);
        border-color: transparent;
        --card-ink: #12352a;
        --card-muted: rgba(18, 53, 42, 0.72);
        --card-badge-bg: var(--accent);
        --card-badge-ink: #fff;
        --card-thumb-border: rgba(14, 92, 68, 0.14);
    }

    .collection-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 4px;
    }

    .collection-badge {
        padding: 4px 9px;
        border-radius: 999px;
        background-color: var(--card-badge-bg);
        color: var(--card-badge-ink);
        font-size: 11px;
        font-weight: 700;
        line-height: 1.3;
        white-space: nowrap;
    }

    .collection-count {
        font-size: 12px;
        color: var(--card-muted);
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
    }

    .collection-card h3 {
        font-size: 20px;
        font-weight: 800;
        letter-spacing: -0.015em;
        line-height: 1.2;
    }

    .collection-subtitle {
        font-size: 13px;
        line-height: 1.45;
        color: var(--card-muted);
    }

    .collection-bottom {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        margin-top: auto;
        padding-top: 10px;
    }

    .collection-previews {
        display: flex;
        align-items: center;
    }

    .collection-previews img {
        width: 40px;
        height: 40px;
        object-fit: contain;
        border-radius: 12px;
        border: 2px solid var(--card-thumb-border);
        background-color: var(--card-thumb-bg);
        padding: 2px;
    }

    .collection-previews img + img {
        margin-left: -10px;
    }

    .collection-action {
        font-size: 13px;
        font-weight: 700;
        white-space: nowrap;
    }

    @media (max-width: 1000px) {
        .collections-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
        }
    }

    @media (max-width: 640px) {
        .collections-grid {
            display: flex;
            gap: 12px;
            margin: 0 -16px;
            padding: 0 16px 6px;
            overflow-x: auto;
            scroll-snap-type: x mandatory;
            scroll-padding-left: 16px;
            -webkit-overflow-scrolling: touch;
            scrollbar-width: none;
        }

        .collections-grid::-webkit-scrollbar {
            display: none;
        }

        .collection-card {
            flex: 0 0 82vw;
            max-width: 340px;
            min-height: 172px;
            scroll-snap-align: start;
        }

        .collections-head {
            flex-wrap: wrap;
            gap: 4px 12px;
        }

        .collections-head h2 {
            font-size: 20px;
        }
    }
`
