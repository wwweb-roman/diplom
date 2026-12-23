import styled from "styled-components"
import LogoSVG from "../../assets/svg/logo.svg?react"

const LogoContainer = ({ className, onClick }) => {
    return (
        <button type="button" className={className} onClick={onClick} aria-label="На главную">
            <span className="logo-full"><LogoSVG /></span>
            <span className="logo-mark" aria-hidden="true">
                <LogoSVG viewBox="0 0 40 44" preserveAspectRatio="xMidYMid meet" />
            </span>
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
        display: block;
    }

    .logo-full,
    .logo-mark {
        display: flex;
        align-items: center;
    }

    .logo-mark {
        display: none;
    }

    /* На узких экранах (до 360px) оставляем только знак, чтобы в шапке поместились все иконки */
    @media (max-width: 359px) {
        padding: 0;

        .logo-full {
            display: none;
        }

        .logo-mark {
            display: flex;
        }

        .logo-mark svg {
            width: 31px;
            height: 34px;
        }
    }
`
