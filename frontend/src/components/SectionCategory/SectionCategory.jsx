import styled from "styled-components"
import { useEffect } from "react"
import { useSelector, useDispatch } from "react-redux"
import { CategoryCard } from "../CategoryCard/CategoryCard"
import { Loader } from "../Loader/Loader"
import { Button } from "../Button/Button"
import { getCategories } from "../../api"
import { actionCategories, actionGlobalError, actionResetFilter } from "../../actions"
import { selectorCategories } from "../../selectors"
import { useFetchData } from "../../hooks"

const SectionCategoryContainer = ({ className }) => {
    const dispatch = useDispatch()

    const { fetchData, isLoading } = useFetchData()
    const categories = useSelector(selectorCategories)

    useEffect(() => {
        if (!categories.length) {
            fetchData(getCategories, actionGlobalError, actionCategories)
        }
    }, [categories.length, fetchData])

    const handleClickResetFilter = () => {
        dispatch(actionResetFilter())
    }


    return (
        <div className={className}>
            <h2>Категории</h2>
            {isLoading || !Object.keys(categories).length ? <Loader /> : <div className="block-categories">
                {categories.map(category => <CategoryCard key={category._id} category={category} />)}
            </div>}
            <Button onClick={handleClickResetFilter}>Сбросить фильтр</Button>
        </div>
    )
}

export const SectionCategory = styled(SectionCategoryContainer)`
    width: 18%;
    display: flex;
    align-self: start;
    flex-direction: column;
    gap: 20px;
    background-color: #fff;
    padding: 10px 20px;
    border-radius: 15px;
    position: relative;

    .block-categories {
        display: flex;
        flex-direction: column;
        gap: 10px;
    }
`