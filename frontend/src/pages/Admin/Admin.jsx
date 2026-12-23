import styled from "styled-components"
import { useState, useEffect } from "react"
import { Loader, ModalAdminEntity, AdminData, AdminOrders, AdminReviews, AdminDashboard, AdminPromoCodes, AdminEmails, AdminCollections } from "../../components"
import { useDispatch, useSelector } from "react-redux"
import { actionAdminData, actionCategories, actionGlobalError } from "../../actions"
import { selectorCategories, selectorShowModalAdmin } from "../../selectors"
import { useFetchData } from "../../hooks"
import { getAdminData, getCategories } from "../../api"

const SECTIONS = [
    { id: "overview", label: "Обзор" },
    { id: "users", label: "Пользователи" },
    { id: "products", label: "Товары" },
    { id: "categories", label: "Категории" },
    { id: "collections", label: "Подборки" },
    { id: "promo-codes", label: "Промокоды" },
    { id: "orders", label: "Заказы" },
    { id: "reviews", label: "Отзывы" },
    { id: "emails", label: "Письма" }
]

const AdminContainer = ({ className }) => {

    const [activeSection, setActiveSection] = useState("overview")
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
            <h1>Администрирование</h1>

            <div className="section-data" role="group" aria-label="Разделы администрирования">
                {SECTIONS.map(section => (
                    <button
                        key={section.id}
                        type="button"
                        onClick={() => handleSelectSection(section.id)}
                        className={activeSection === section.id ? "btn-active link-section" : "link-section"}
                        aria-pressed={activeSection === section.id}
                    >
                        {section.label}
                    </button>
                ))}
            </div>

            {isLoading ? <Loader /> :
                activeSection === "overview" ? <AdminDashboard onOpenSection={handleSelectSection} /> :
                    activeSection === "promo-codes" ? <AdminPromoCodes /> :
                        activeSection === "collections" ? <AdminCollections /> :
                        activeSection === "emails" ? <AdminEmails /> :
                            activeSection === "orders" ? <AdminOrders /> :
                                activeSection === "reviews" ? <AdminReviews /> :
                                    <AdminData type={activeSection} />}

            {showModalAdmin && ["users", "products", "categories"].includes(activeSection) && (
                <ModalAdminEntity type={activeSection} />
            )}
        </div>
    )
}

export const Admin = styled(AdminContainer)`

    width: 100%;
    max-width: var(--container);
    margin: 0 auto;
    padding: 28px 24px 64px;
    position: relative;
    min-height: 60vh;
    display: flex;
    flex-direction: column;
    gap: 18px;

    h1 {
        font-size: 34px;
        font-weight: 800;
        letter-spacing: -0.02em;
        line-height: 1.1;
    }

    .section-data {
        display: inline-flex;
        align-self: flex-start;
        flex-wrap: wrap;
        gap: 4px;
        padding: 4px;
        background-color: var(--surface);
        border: 1px solid var(--border);
        border-radius: var(--radius-md);
    }

    .link-section {
        padding: 8px 16px;
        border-radius: 10px;
        font-size: 14px;
        font-weight: 500;
        line-height: 1.3;
        color: var(--muted);
        cursor: pointer;
        transition: background-color 0.15s ease, color 0.15s ease;
    }

    .link-section:hover {
        color: var(--ink);
        background-color: var(--surface-muted);
    }

    .btn-active,
    .btn-active:hover {
        background-color: var(--accent);
        color: #fff;
        font-weight: 600;
    }

    @media (max-width: 640px) {
        padding: 20px 16px 48px;

        h1 {
            font-size: 28px;
        }

        .link-section {
            padding: 8px 12px;
        }
    }
`
