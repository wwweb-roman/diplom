import { useEffect } from "react"
import styled from "styled-components"
import { getBasket } from "../../api"
import { Loader, BasketCard, BasketInfo } from "../../components"
import { useSelector } from "react-redux"
import { actionBasket, actionGlobalError } from "../../actions"
import { selectorBasket, selectorUser } from "../../selectors"
import { useNavigate, useLocation } from "react-router"
import { useFetchData } from "../../hooks"

const BasketContainer = ({ className }) => {
    const navigate = useNavigate()
    const location = useLocation()
    const user = useSelector(selectorUser)
    const basket = useSelector(selectorBasket)
    const repeatNotice = location.state?.repeatNotice || null

    const { fetchData, isLoading } = useFetchData()

    useEffect(() => {
        if (user) {
            if (!Object.keys(basket).length) {
                fetchData(getBasket, actionGlobalError, actionBasket, [user._id])
            }
        } else {
            navigate("/login")
        }
    }, [user, basket, fetchData, navigate])

    const products = basket.products || []

    return (
        <div className={className}>
            <h1>Корзина</h1>

            {repeatNotice && (
                <div className="repeat-notice" role="status">
                    <p>
                        Товары из заказа №{repeatNotice.orderId} добавлены в корзину.
                        {repeatNotice.adjusted.length > 0 && ` Количество уменьшено по остаткам: ${repeatNotice.adjusted.map(title => `«${title}»`).join(", ")}.`}
                        {repeatNotice.skipped.length > 0 && ` Нет в наличии: ${repeatNotice.skipped.map(title => `«${title}»`).join(", ")}.`}
                    </p>
                </div>
            )}

            {isLoading || !Object.keys(basket).length ? <Loader /> :
                <div className="block-products-info">
                    <div className="products">
                        {products.length === 0 ? (
                            <div className="empty">
                                <h2>Пусто. Добавьте товары</h2>
                                <p>Выберите что-нибудь в каталоге — товары появятся здесь.</p>
                                <button type="button" className="catalog-link" onClick={() => navigate("/")}>
                                    Перейти в каталог
                                </button>
                            </div>
                        ) : products.map(product => <BasketCard key={product._id} product={product} />)}
                    </div>

                    <BasketInfo products={products} />
                </div>}
        </div>
    )
}

export const Basket = styled(BasketContainer)`
    width: 100%;
    max-width: var(--container);
    margin: 0 auto;
    padding: 28px 24px 64px;
    position: relative;
    min-height: 60vh;
    display: flex;
    flex-direction: column;
    gap: 20px;

    h1 {
        font-size: 34px;
        font-weight: 800;
        letter-spacing: -0.02em;
        line-height: 1.1;
    }

    .repeat-notice {
        padding: 12px 16px;
        border-radius: var(--radius-md);
        background-color: var(--accent-tint);
        color: var(--accent);
        font-size: 14px;
        font-weight: 500;
        line-height: 1.5;
    }

    .block-products-info {
        display: flex;
        align-items: flex-start;
        gap: 24px;
    }

    .products {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 14px;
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

    @media (max-width: 960px) {
        .block-products-info {
            flex-direction: column;
        }
    }

    @media (max-width: 640px) {
        padding: 20px 16px 48px;

        h1 {
            font-size: 28px;
        }
    }
`
