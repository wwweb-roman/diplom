import styled from "styled-components"
import { useState, useEffect } from "react"
import { Loader, Search, ModalAdminEntity, AdminData, AdminOrders } from "../../components"
import { useDispatch, useSelector } from "react-redux"
import { actionAdminData, actionCategories, actionGlobalError } from "../../actions"
import { selectorCategories, selectorShowModalAdmin } from "../../selectors"
import { useFetchData } from "../../hooks"
import { getAdminData, getCategories } from "../../api"

const AdminContainer = ({ className }) => {

    const [activeSection, setActiveSection] = useState("users")
    const dispatch = useDispatch()

    const showModalAdmin = useSelector(selectorShowModalAdmin)
    const categories = useSelector(selectorCategories)
    const { fetchData, isLoading } = useFetchData()

    useEffect(() => {
        fetchData(getAdminData, actionGlobalError, actionAdminData, [activeSection])
    }, [activeSection, fetchData])

    useEffect(() => {
        if (!categories.length) {
            fetchData(getCategories, actionGlobalError, actionCategories)
        }
    }, [categories.length, fetchData])

    const handleSelectSection = (section) => {
        if (section === activeSection) return
        // Сбрасываем данные предыдущего раздела, чтобы новый не отрисовался со старым списком
        dispatch(actionAdminData(null))
        setActiveSection(section)
    }

    return (
        <div className={className}>

            <Search />

            <div className="section-data">
                <button onClick={() => handleSelectSection("users")} className={activeSection == "users" ? "btn-active link-section" : "link-section"}>Пользователи</button>
                <button onClick={() => handleSelectSection("products")} className={activeSection == "products" ? "btn-active link-section" : "link-section"}>Продукты</button>
                <button onClick={() => handleSelectSection("categories")} className={activeSection == "categories" ? "btn-active link-section" : "link-section"}>Категории</button>
                <button onClick={() => handleSelectSection("orders")} className={activeSection == "orders" ? "btn-active link-section" : "link-section"}>Заказы</button>
            </div>

            {isLoading ? <Loader /> :
                activeSection === "orders" ? <AdminOrders /> : <AdminData type={activeSection} />}

            {showModalAdmin && activeSection !== "orders" && <ModalAdminEntity type={activeSection} />}

        </div>
    )
}

export const Admin = styled(AdminContainer)`

    display: flex;
    flex-direction: column;
    gap: 20px;

    .section-data {
        display: flex;
        gap: 20px;
    }
    button {
        padding: 10px 15px;
        font-size: 16px;
        background-color: #ffffff;
        color: black;
        border: 1px solid #005bff;
        border-radius: 15px;
        cursor: pointer;
    }

    .btn-active {
        background-color: #005bff;
        color: #fff;
    }

    button:hover {
        opacity: 0.5;
    }
`