import styled from "styled-components"
import { useState } from "react"
import { useDispatch, useSelector } from "react-redux"
import { selectorAdminProductsData } from "../../selectors"
import { AdminItem } from "../AdminItem/AdminItem"
import { Button } from "../Button/Button"
import { Loader } from "../Loader/Loader"
import { actionAdminProductsData, actionGlobalError } from "../../actions"
import { useNavigate } from "react-router"
import { ModalAdminItem } from "../ModalAdminItem/ModalAdminItem"

const AdminProductsContainer = ({ className }) => {
    const dispatch = useDispatch()
    const navigate = useNavigate()
    const adminProductsData = useSelector(selectorAdminProductsData)
    const [isLoading, setIsLoading] = useState(false)
    const [showModal, setShowModal] = useState(false)

    console.log("products", adminProductsData)

    const handleClickAddProduct = () => {

        setShowModal(true)


        // setIsLoading(true)
        // fetch("http://localhost:3000/product", {
        //     method: "POST",
        //     headers: {
        //         "Content-Type": "application/json;charset=utf-8"
        //     },
        //     body: JSON.stringify({
        //         title: "VXE Игровая мышь беспроводная Dragonfly R1 SE+",
        //         price: 1531,
        //         image_url: "https://ir.ozone.ru/s3/multimedia-1-e/wc1000/7693603970.jpg",
        //         count: 234,
        //         category: "69ee52e82c30ec2a57cdee76",
        //         discount: 20
        //     })
        // })
        // .then(loaded => loaded.json())
        // .then(loaded => {
        //     const { data, error } = loaded

        //     if (error) {
        //         dispatch(actionGlobalError(error))
        //         navigate("/errors")
        //     }

        //     console.log(loaded)
        //     dispatch(actionAdminProductsData(data))
        // })
        // .finally(() => setIsLoading(false))

    }
    return (
        <div className={className}>
            {isLoading ? <Loader /> : <>
                <h2>Продукты</h2>
                <Button onClick={handleClickAddProduct} className="btn-add-product">Добавить продукт</Button>
                {adminProductsData && adminProductsData.map((product, index) => <AdminItem key={index} data={product} name={product.title} index={index} />)}
            </>}

            {showModal && <ModalAdminItem setShowModal={setShowModal} />}
        </div>
    )
}

export const AdminProducts = styled(AdminProductsContainer)`
    display: flex;
    flex-direction: column;
    gap: 20px;

    .btn-add-product {
        display: flex;
        align-self: start;
    }
`