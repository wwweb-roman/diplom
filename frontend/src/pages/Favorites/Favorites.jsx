import styled from "styled-components"
import { useEffect, useState } from "react"
import { useDispatch, useSelector } from "react-redux"
import { useNavigate } from "react-router"
import { getFavorites } from "../../api"
import { Loader, ProductCard } from "../../components"
import { actionFavorites, actionUser } from "../../actions"
import { selectorFavorites, selectorUser } from "../../selectors"

const pluralizeFavorites = (count) => {
    const mod10 = count % 10
    const mod100 = count % 100
    if (mod10 === 1 && mod100 !== 11) return "товар"
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "товара"
    return "товаров"
}

const FavoritesContainer = ({ className }) => {
    const dispatch = useDispatch()
    const navigate = useNavigate()
    const user = useSelector(selectorUser)
    const favoriteIds = useSelector(selectorFavorites)

    const [products, setProducts] = useState([])
    const [isLoading, setIsLoading] = useState(true)
    const [error, setError] = useState("")

    useEffect(() => {
        if (!user) {
            navigate("/login")
            return
        }

        let cancelled = false

        getFavorites()
            .then((result) => {
                if (cancelled) return
                if (result.status === 401) {
                    localStorage.removeItem("user")
                    dispatch(actionUser(null))
                    navigate("/login")
                    return
                }
                if (result.error) {
                    setError(result.error)
                    return
                }
                setProducts(result.data.products)
                dispatch(actionFavorites(result.data.ids))
            })
            .catch(() => {
                if (!cancelled) setError("Не удалось загрузить избранное")
            })
            .finally(() => {
                if (!cancelled) setIsLoading(false)
            })

        return () => {
            cancelled = true
        }
    }, [user, dispatch, navigate])

    if (!user) {
        return <div className={className}><Loader /></div>
    }

    // Список фильтруем по актуальным id из стора: снятие сердечка сразу убирает товар
    const visibleProducts = products.filter((product) => favoriteIds.includes(product._id))

    return (
        <div className={className}>
            <div className="favorites-head">
                <h1>Избранное</h1>
                {!isLoading && !error && visibleProducts.length > 0 && (
                    <p className="count">{visibleProducts.length} {pluralizeFavorites(visibleProducts.length)}</p>
                )}
            </div>

            {isLoading ? <Loader /> :
                error ? <p className="notes error" role="alert">{error}</p> :
                    visibleProducts.length === 0 ? (
                        <div className="empty">
                            <h2>В избранном пока пусто</h2>
                            <p>Нажимайте на сердечко в каталоге, чтобы сохранять интересные товары.</p>
                            <button type="button" className="catalog-link" onClick={() => navigate("/")}>
                                Перейти в каталог
                            </button>
                        </div>
                    ) : (
                        <div className="favorites-grid">
                            {visibleProducts.map(product => <ProductCard key={product._id} product={product} />)}
                        </div>
                    )}
        </div>
    )
}

export const Favorites = styled(FavoritesContainer)`
    width: 100%;
    max-width: var(--container);
    margin: 0 auto;
    padding: 28px 24px 64px;
    min-height: 60vh;
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 20px;

    .favorites-head {
        display: flex;
        flex-direction: column;
        gap: 6px;
    }

    h1 {
        font-size: 34px;
        font-weight: 800;
        letter-spacing: -0.02em;
        line-height: 1.1;
    }

    .count {
        font-size: 14px;
        color: var(--muted);
    }

    .notes {
        font-size: 16px;
        color: var(--muted);
    }

    .notes.error {
        padding: 10px 12px;
        border-radius: var(--radius-sm);
        background-color: var(--danger-tint);
        color: var(--danger);
    }

    .empty {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 10px;
        padding: 32px;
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

    .catalog-link {
        height: 42px;
        margin-top: 6px;
        padding: 0 18px;
        border-radius: 12px;
        background-color: var(--accent);
        color: #fff;
        font-size: 15px;
        font-weight: 600;
        cursor: pointer;
        transition: background-color 0.15s ease;
    }

    .catalog-link:hover {
        background-color: var(--accent-hover);
    }

    .favorites-grid {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 20px;
    }

    @media (max-width: 1000px) {
        .favorites-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
        }
    }

    @media (max-width: 640px) {
        padding: 20px 16px 48px;

        h1 {
            font-size: 28px;
        }

        .favorites-grid {
            grid-template-columns: 1fr;
            gap: 16px;
        }
    }
`
