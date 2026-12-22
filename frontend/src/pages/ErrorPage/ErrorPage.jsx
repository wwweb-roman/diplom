import { useSelector } from "react-redux"
import styled from "styled-components"
import { selectorGlobalError } from "../../selectors"
import SadErrorsSVG from "../../assets/svg/sad-errors.svg?react"
import { ErrorMessage } from "../../components"
import { useNavigate } from "react-router"

const ErrorPageContainer = ({ className }) => {
    const navigate = useNavigate()
    const globalError = useSelector(selectorGlobalError)

    return (
        <div className={className}>
            <div className="icon">
                <SadErrorsSVG />
            </div>
            <div className="info">
                <h2>Ошибка</h2>
                <p>Проблемы на сервере. Повторите попытку позже.</p>
                <p className="server-message">Сообщение от сервера: <ErrorMessage errorMessage={globalError} /></p>
                <button type="button" onClick={() => navigate("/")}>Перейти на главную</button>
            </div>
        </div>
    )
}

export const ErrorPage = styled(ErrorPageContainer)`
    width: 100%;
    max-width: var(--container);
    min-height: 60vh;
    margin: 0 auto;
    padding: 48px 24px 64px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-wrap: wrap;
    gap: 40px;

    .icon {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 200px;
        height: 200px;
        border-radius: 50%;
        background-color: var(--surface);
        border: 1px solid var(--border);
    }

    .icon svg {
        width: 110px;
        height: 110px;
    }

    .info {
        max-width: 480px;
        display: flex;
        flex-direction: column;
        gap: 14px;
    }

    h2 {
        font-size: 30px;
        font-weight: 800;
        letter-spacing: -0.015em;
    }

    p {
        color: var(--muted);
        line-height: 1.55;
    }

    .server-message {
        padding: 12px 14px;
        border-radius: var(--radius-sm);
        background-color: var(--surface);
        border: 1px solid var(--border);
        font-size: 14px;
        overflow-wrap: anywhere;
    }

    button {
        align-self: flex-start;
        height: 44px;
        margin-top: 4px;
        padding: 0 20px;
        border-radius: 12px;
        background-color: var(--accent);
        color: #fff;
        font-size: 15px;
        font-weight: 600;
        cursor: pointer;
        transition: background-color 0.15s ease;
    }

    button:hover {
        background-color: var(--accent-hover);
    }
`
