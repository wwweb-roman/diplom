import styled from "styled-components"
import { useEffect, useState } from "react"
import { getRelatedProducts } from "../../api"
import { ProductCard } from "../ProductCard/ProductCard"

const EMPTY_DATA = { similar: [], bought_together: [] }

const RelatedProductsContainer = ({ className, productId }) => {
    const [state, setState] = useState({ productId: null, data: EMPTY_DATA, error: "" })

    useEffect(() => {
        if (!productId) return

        let cancelled = false

        getRelatedProducts(productId)
            .then((result) => {
                if (cancelled) return
                setState({
                    productId: String(productId),
                    data: result.error || !result.data ? EMPTY_DATA : result.data,
                    error: result.error || ""
                })
            })
            .catch(() => {
                if (!cancelled) {
                    setState({ productId: String(productId), data: EMPTY_DATA, error: "Не удалось загрузить похожие товары" })
                }
            })

        return () => {
            cancelled = true
        }
    }, [productId])

    const isCurrent = state.productId === String(productId)
    if (!isCurrent) return null

    const { similar = [], bought_together: boughtTogether = [] } = state.data || EMPTY_DATA
    if (similar.length === 0 && boughtTogether.length === 0) return null

    return (
        <div className={className}>
            {similar.length > 0 && (
                <section className="related-section" aria-labelledby="similar-title">
                    <h2 id="similar-title">Похожие товары</h2>
                    <div className="related-grid">
                        {similar.map(product => <ProductCard key={product._id} product={product} />)}
                    </div>
                </section>
            )}

            {boughtTogether.length > 0 && (
                <section className="related-section" aria-labelledby="together-title">
                    <h2 id="together-title">С этим покупают</h2>
                    <div className="related-grid">
                        {boughtTogether.map(product => <ProductCard key={product._id} product={product} />)}
                    </div>
                </section>
            )}
        </div>
    )
}

export const RelatedProducts = styled(RelatedProductsContainer)`
    display: flex;
    flex-direction: column;
    gap: 26px;
    margin-top: 8px;

    .related-section {
        display: flex;
        flex-direction: column;
        gap: 14px;
    }

    .related-section h2 {
        font-size: 24px;
        font-weight: 800;
        letter-spacing: -0.015em;
        line-height: 1.2;
    }

    .related-grid {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 18px;
    }

    @media (max-width: 1000px) {
        .related-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
        }
    }

    @media (max-width: 640px) {
        .related-section {
            gap: 10px;
        }

        .related-grid {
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

        .related-grid::-webkit-scrollbar {
            display: none;
        }

        .related-grid > * {
            flex: 0 0 78vw;
            max-width: 300px;
            scroll-snap-align: start;
        }

        .related-section h2 {
            font-size: 20px;
        }
    }
`
