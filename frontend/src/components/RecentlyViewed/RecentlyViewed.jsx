import styled from "styled-components"
import { useId, useMemo, useSyncExternalStore } from "react"
import { ProductCard } from "../ProductCard/ProductCard"
import {
    clearRecentlyViewed,
    getRecentlyViewedSnapshot,
    parseRecentlyViewed,
    subscribeRecentlyViewed
} from "../../utils"

// Блок «Вы смотрели»: последние просмотренные товары из localStorage
const RecentlyViewedContainer = ({ className, excludeId = null, limit = 4 }) => {
    const titleId = useId()
    const snapshot = useSyncExternalStore(subscribeRecentlyViewed, getRecentlyViewedSnapshot, () => "[]")

    const products = useMemo(() => (
        parseRecentlyViewed(snapshot)
            .filter((product) => excludeId === null || String(product._id) !== String(excludeId))
            .slice(0, limit)
    ), [snapshot, excludeId, limit])

    if (products.length === 0) return null

    return (
        <section className={className} aria-labelledby={titleId}>
            <div className="recent-head">
                <h2 id={titleId}>Вы смотрели</h2>
                <button type="button" className="clear-btn" onClick={clearRecentlyViewed}>
                    Очистить историю
                </button>
            </div>
            <div className="recent-grid">
                {products.map((product) => <ProductCard key={product._id} product={product} />)}
            </div>
        </section>
    )
}

export const RecentlyViewed = styled(RecentlyViewedContainer)`
    display: flex;
    flex-direction: column;
    gap: 14px;

    .recent-head {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 12px;
    }

    .recent-head h2 {
        font-size: 24px;
        font-weight: 800;
        letter-spacing: -0.015em;
        line-height: 1.2;
    }

    .clear-btn {
        font-size: 13px;
        font-weight: 500;
        color: var(--muted);
        cursor: pointer;
        transition: color 0.15s ease;
    }

    .clear-btn:hover {
        color: var(--accent);
    }

    .recent-grid {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 18px;
    }

    @media (max-width: 1000px) {
        .recent-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
        }
    }

    @media (max-width: 640px) {
        .recent-grid {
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

        .recent-grid::-webkit-scrollbar {
            display: none;
        }

        .recent-grid > * {
            flex: 0 0 78vw;
            max-width: 300px;
            scroll-snap-align: start;
        }

        .recent-head h2 {
            font-size: 20px;
        }
    }
`
