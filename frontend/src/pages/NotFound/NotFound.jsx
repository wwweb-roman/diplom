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
    min-height: 70vh;
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    gap: 16px;
    text-align: center;

    .code {
        font-size: 96px;
        font-weight: 800;
        line-height: 1;
        color: #005bff;
    }

    .description {
        max-width: 420px;
        font-size: 16px;
        color: #555;
    }

    button {
        margin-top: 8px;
        padding: 10px 20px;
        font-size: 16px;
        font-family: inherit;
        background-color: #005bff;
        color: #fff;
        border: 0;
        border-radius: 15px;
        cursor: pointer;
    }

    button:hover {
        opacity: 0.7;
    }
`
