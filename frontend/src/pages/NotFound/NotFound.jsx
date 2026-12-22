import styled from "styled-components"
import { useNavigate } from "react-router"

const NotFoundContainer = ({ className }) => {
    const navigate = useNavigate()

    return (
        <div className={className}>
            <p className="code">404</p>
            <h2>Страница не найдена</h2>
            <p className="description">Возможно, страница была удалена или в адресе допущена опечатка.</p>
            <button type="button" onClick={() => navigate("/")}>Перейти на главную</button>
        </div>
    )
}

export const NotFound = styled(NotFoundContainer)`
    width: 100%;
    max-width: var(--container);
    min-height: 62vh;
    margin: 0 auto;
    padding: 48px 24px 64px;
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    gap: 14px;
    text-align: center;

    .code {
        font-size: 104px;
        font-weight: 800;
        line-height: 1;
        letter-spacing: -0.04em;
        color: var(--accent);
    }

    h2 {
        font-size: 26px;
        font-weight: 800;
        letter-spacing: -0.01em;
    }

    .description {
        max-width: 420px;
        font-size: 16px;
        color: var(--muted);
    }

    button {
        height: 46px;
        margin-top: 8px;
        padding: 0 22px;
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
