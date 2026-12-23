import styled from "styled-components"
import { useNavigate } from "react-router"
import { useSelector } from "react-redux"
import { ButtonPanel } from "../ButtonPanel/ButtonPanel"
import LoginSVG from "../../assets/svg/login.svg?react"
import BasketSVG from "../../assets/svg/basket.svg?react"
import LogoutSVG from "../../assets/svg/logout.svg?react"
import OrdersSVG from "../../assets/svg/orders.svg?react"
import HeartSVG from "../../assets/svg/heart.svg?react"
import PromoSVG from "../../assets/svg/promo.svg?react"
import { postLogout } from "../../api"
import { Loader } from "../Loader/Loader"
import { actionGlobalError, actionUser } from "../../actions"
import { selectorBasket, selectorUser, selectorFavorites } from "../../selectors"
import { useFetchData } from "../../hooks"

const PanelContainer = ({ className }) => {

    const navigate = useNavigate()
    const user = useSelector(selectorUser)
    const basket = useSelector(selectorBasket)
    const favorites = useSelector(selectorFavorites)

    const { fetchData, isLoading } = useFetchData()

    const cartCount = (basket?.products || []).reduce((sum, item) => sum + item.selected_count, 0)

    const hadleClickLogout = async () => {
        localStorage.removeItem("user")
        await fetchData(postLogout, actionGlobalError, actionUser)
        navigate("/")
    }

    return (
        <div className={className}>
            {isLoading ? <Loader /> : <>
                {user &&
                    <button type="button" className="user-chip" onClick={() => navigate("/profile")} aria-label="Профиль" title="Профиль">
                        <span className="avatar" aria-hidden="true">{user.name?.trim().charAt(0).toUpperCase()}</span>
                        <span className="user-name">{user.name}</span>
                    </button>}

                {user && <ButtonPanel onClick={() => navigate("/orders")} icon={<OrdersSVG />} aria-label="Заказы">
                    <span className="label">Заказы</span>
                </ButtonPanel>}

                {user && <ButtonPanel onClick={() => navigate("/favorites")} icon={<HeartSVG />} aria-label="Избранное">
                    <span className="label">Избранное</span>
                    {favorites.length > 0 && <span className="fav-badge">{favorites.length}</span>}
                </ButtonPanel>}

                <ButtonPanel onClick={() => navigate("/promo")} icon={<PromoSVG />} aria-label="Акции">
                    <span className="label">Акции</span>
                </ButtonPanel>

                <ButtonPanel onClick={() => navigate("/basket")} icon={<BasketSVG />} aria-label="Корзина">
                    <span className="label">Корзина</span>
                    {cartCount > 0 && <span className="cart-badge">{cartCount}</span>}
                </ButtonPanel>

                {user
                    ? <ButtonPanel onClick={hadleClickLogout} icon={<LogoutSVG />} aria-label="Выйти">
                        <span className="label">Выйти</span>
                    </ButtonPanel>
                    : <ButtonPanel className="login-btn" onClick={() => navigate("/login")} icon={<LoginSVG />} aria-label="Войти">
                        <span className="label">Войти</span>
                    </ButtonPanel>}
            </>}
        </div>
    )
}

export const Panel = styled(PanelContainer)`
    display: flex;
    align-items: center;
    gap: 4px;

    .user-chip {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-right: 6px;
        padding: 4px 12px 4px 4px;
        border-radius: 999px;
        background: var(--surface);
        border: 1px solid var(--border);
        cursor: pointer;
        transition: border-color 0.15s ease;
    }

    .user-chip:hover {
        border-color: var(--ink);
    }

    .avatar {
        width: 28px;
        height: 28px;
        border-radius: 50%;
        background: var(--accent-tint);
        color: var(--accent);
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 13px;
        font-weight: 700;
    }

    .user-name {
        max-width: 130px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: 14px;
        font-weight: 600;
    }

    .cart-badge {
        min-width: 20px;
        height: 20px;
        padding: 0 6px;
        border-radius: 999px;
        background: var(--highlight);
        color: var(--highlight-ink);
        font-size: 12px;
        font-weight: 700;
        line-height: 1;
        display: inline-flex;
        align-items: center;
        justify-content: center;
    }

    .fav-badge {
        min-width: 20px;
        height: 20px;
        padding: 0 6px;
        border-radius: 999px;
        background: var(--favorite);
        color: #fff;
        font-size: 12px;
        font-weight: 700;
        line-height: 1;
        display: inline-flex;
        align-items: center;
        justify-content: center;
    }

    .login-btn {
        background-color: var(--accent);
        color: #fff;
    }

    .login-btn:hover {
        background-color: var(--accent-hover);
    }

    @media (max-width: 720px) {
        gap: 0;

        .label {
            display: none;
        }

        & > button {
            position: relative;
            padding: 6px;
        }

        & > button svg {
            width: 21px;
            height: 21px;
        }

        .user-chip {
            width: 32px;
            height: 32px;
            margin-right: 2px;
            padding: 0;
            justify-content: center;
            border: 0;
            background: transparent;
        }

        .user-name {
            display: none;
        }

        .cart-badge,
        .fav-badge {
            position: absolute;
            top: 0;
            right: -2px;
            min-width: 16px;
            height: 16px;
            padding: 0 4px;
            font-size: 10px;
            box-shadow: 0 0 0 2px var(--bg);
        }
    }

    /* На самых узких телефонах (360px и меньше) ещё немного ужимаем иконки */
    @media (max-width: 380px) {
        & > button {
            padding: 5px;
        }

        & > button svg {
            width: 20px;
            height: 20px;
        }

        .user-chip {
            width: 30px;
            height: 30px;
            margin-right: 0;
        }

        .avatar {
            width: 28px;
            height: 28px;
        }
    }
`
