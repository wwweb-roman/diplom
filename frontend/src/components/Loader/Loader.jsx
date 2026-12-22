import styled, { keyframes } from "styled-components"

const spin = keyframes`
    to {
        transform: rotate(360deg);
    }
`

const LoaderContainer = ({ className }) => {
    return (
        <div className={className} role="status" aria-label="Загрузка">
        </div>
    )
}

export const Loader = styled(LoaderContainer)`
    position: absolute;
    top: 50%;
    left: 50%;
    width: 40px;
    height: 40px;
    border: 4px solid var(--border);
    border-top-color: var(--accent);
    border-radius: 50%;
    transform: translate(-50%, -50%);
    animation: ${spin} 0.8s linear infinite;
`
