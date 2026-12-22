import styled from "styled-components"

const ErrorMessageContainer = ({ className, errorMessage }) => {

    return (
        <span className={className}>{errorMessage}</span>
    )
}

export const ErrorMessage = styled(ErrorMessageContainer)`
    display: block;
    margin-top: 2px;
    font-size: 12px;
    line-height: 1.35;
    color: var(--danger);
`
