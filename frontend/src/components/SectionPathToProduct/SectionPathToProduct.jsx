import styled from "styled-components"

const SectionPathToProductContainer = ({ className, _id, category }) => {

    return (
        <div className={className}>Товары - {category} - {_id}</div>
    )
}

export const SectionPathToProduct = styled(SectionPathToProductContainer)`
    display: flex;
    align-self: start;
    justify-self: start;
`
