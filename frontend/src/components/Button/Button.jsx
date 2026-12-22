import styled from "styled-components"

const ButtonContainer = ({ className, children, onClick, ...rest }) => {
    return (
        <button type="button" className={className} onClick={onClick} {...rest}>{children}</button>
    )
}

export const Button = styled(ButtonContainer)`
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    height: 42px;
    padding: 0 18px;
    border: 0;
    border-radius: 12px;
    background-color: var(--accent);
    color: #fff;
    font-size: 14px;
    font-weight: 600;
    line-height: 1.2;
    white-space: nowrap;
    cursor: pointer;
    transition: background-color 0.15s ease;

    &:hover {
        background-color: var(--accent-hover);
    }
`
