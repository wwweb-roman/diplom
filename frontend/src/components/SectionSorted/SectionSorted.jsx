import { useDispatch, useSelector } from "react-redux"
import styled from "styled-components"
import { actionPriceFind } from "../../actions"
import { selectorPriceFind } from "../../selectors"

const SectionSortedContainer = ({ className }) => {

    const dispatch = useDispatch()
    const priceFind = useSelector(selectorPriceFind)

    return (
        <div className={className}>
            <h2>Сортировка</h2>
            <button
                type="button"
                className={priceFind === "more" ? "block-option active" : "block-option"}
                onClick={() => dispatch(actionPriceFind("more"))}
            >
                Дороже
            </button>
            <button
                type="button"
                className={priceFind === "cheaper" ? "block-option active" : "block-option"}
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
    gap: 20px;
    align-self: start;

    .block-option {
        cursor: pointer;
        background-color: #fff;
        padding: 10px 20px;
        border-radius: 15px;
        border: 2px solid transparent;
        font-family: inherit;
        font-size: 16px;
        color: inherit;
    }

    .block-option:hover {
        opacity: 0.5;
    }

    .active {
        border: 2px solid #005bff;
    }
`
