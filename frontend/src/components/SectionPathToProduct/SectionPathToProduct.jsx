import styled from "styled-components"
import { useNavigate } from "react-router"

const SectionPathToProductContainer = ({ className, _id, category }) => {
    const navigate = useNavigate()

    return (
        <nav className={className} aria-label="Путь к товару">
            <button type="button" onClick={() => navigate("/")}>Каталог</button>
            <span className="sep">/</span>
            <span>{category}</span>
            <span className="sep">/</span>
            <span className="current">{_id}</span>
        </nav>
    )
}

export const SectionPathToProduct = styled(SectionPathToProductContainer)`
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
    font-size: 14px;
    color: var(--muted);

    button {
        color: inherit;
        cursor: pointer;
    }

    button:hover {
        color: var(--accent);
    }

    .sep {
        opacity: 0.5;
    }

    .current {
        color: var(--ink);
        font-weight: 600;
    }
`
