import styled from "styled-components"
import { Logo } from "../Logo/Logo"
import { Panel } from "../Panel/Panel"
import { useNavigate } from "react-router"

const HeaderContainer = ({ className }) => {
    const navigate = useNavigate()

    return (
        <header className={className}>
            <div className="header-inner">
                <Logo onClick={() => navigate("/")} />
                <Panel />
            </div>
        </header>
    )
}

export const Header = styled(HeaderContainer)`
    position: sticky;
    top: 0;
    z-index: 30;
    width: 100%;
    background: rgba(244, 246, 243, 0.86);
    backdrop-filter: blur(12px);
    border-bottom: 1px solid var(--border);

    .header-inner {
        width: 100%;
        max-width: var(--container);
        margin: 0 auto;
        padding: 12px 24px;
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 16px;
    }

    @media (max-width: 720px) {
        .header-inner {
            padding: 10px 12px;
            gap: 8px;
        }
    }
`
