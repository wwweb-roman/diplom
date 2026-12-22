import { useDispatch, useSelector } from "react-redux"
import styled from "styled-components"
import { actionPriceFind } from "../../actions"
import { selectorPriceFind } from "../../selectors"

const SectionSortedContainer = ({ className }) => {

    const dispatch = useDispatch()
    const priceFind = useSelector(selectorPriceFind)

    return (
        <div className={className}>
            <span className="label">Сортировка</span>
            <button
                type="button"
                className="block-option"
                aria-pressed={priceFind === "more"}
                onClick={() => dispatch(actionPriceFind("more"))}
            >
                Дороже
            </button>
            <button
                type="button"
                className="block-option"
                aria-pressed={priceFind === "cheaper"}
                onClick={() => dispatch(actionPriceFind("cheaper"))}
            >
                Дешевле
            </button>
        </div>
    )
}

export const SectionSorted = styled(SectionSortedContainer)`
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;

    .label {
        margin-right: 6px;
        font-size: 14px;
        color: var(--muted);
    }

    .block-option {
        padding: 8px 14px;
        border-radius: 999px;
        border: 1px solid transparent;
        background-color: transparent;
        color: var(--muted);
        font-size: 14px;
        font-weight: 500;
        line-height: 1.3;
        cursor: pointer;
        transition: background-color 0.15s ease, color 0.15s ease;

        &:hover {
            color: var(--ink);
            background-color: var(--surface-muted);
        }

        &[aria-pressed="true"] {
            background-color: var(--accent-tint);
            color: var(--accent);
            font-weight: 600;
        }
    }
`
