import styled from "styled-components"

const ButtonPanelContainer = ({ className, icon, children, ...rest }) => {
    return (
        <button type="button" className={className} {...rest}>
            {icon}
            {children}
        </button>
    )
}

export const ButtonPanel = styled(ButtonPanelContainer)`
    display: inline-flex;
    flex-direction: row;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 8px 12px;
    border-radius: 12px;
    background-color: transparent;
    border: 0;
    color: var(--ink);
    font-size: 14px;
    font-weight: 500;
    line-height: 1.2;
    white-space: nowrap;
    cursor: pointer;
    transition: background-color 0.15s ease, color 0.15s ease;

    &:hover {
        background-color: var(--surface-muted);
    }

    svg {
        width: 22px;
        height: 22px;
        flex-shrink: 0;
    }

    @media (max-width: 720px) {
        padding: 8px;
    }
`
