import styled from "styled-components"
import LogoSVG from "../../assets/svg/logo.svg?react"

const LogoContainer = ({ className, onClick }) => {
    return (
        <button type="button" className={className} onClick={onClick} aria-label="На главную">
            <LogoSVG />
        </button>
    )
}

export const Logo = styled(LogoContainer)`
    cursor: pointer;
    display: flex;
    align-items: center;
    padding: 4px 0;

    svg {
        height: 34px;
        width: auto;
    }
`
