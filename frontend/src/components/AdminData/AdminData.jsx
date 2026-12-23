import styled from "styled-components"
import { useDispatch, useSelector } from "react-redux"
import { AdminEntity } from "../AdminEntity/AdminEntity"
import { Button } from "../Button/Button"
import { actionActiveEditableContent, actionShowModalAdmin } from "../../actions"
import { selectorAdminData } from "../../selectors"

const SECTION_LABELS = {
    users: { title: "Пользователи", add: "Добавить пользователя" },
    products: { title: "Товары", add: "Добавить товар" },
    categories: { title: "Категории", add: "Добавить категорию" }
}

const AdminDataContainer = ({ className, type }) => {
    const dispatch = useDispatch()

    const adminData = useSelector(selectorAdminData)
    const labels = SECTION_LABELS[type] || { title: type, add: `Добавить ${type}` }

    const handleClickAddUser = () => {
        dispatch(actionShowModalAdmin(true))

        type == "users" && dispatch(actionActiveEditableContent({ name: "", login: "", email: "", password: "", role: "" }))
        type == "products" && dispatch(actionActiveEditableContent({ title: "", price: "", image_url: "", count: "", category: "", discount: "", description: "", specs: "" }))
        type == "categories" && dispatch(actionActiveEditableContent({ title: "", name: "" }))
    }

    return (
        <div className={className}>
            <div className="section-head">
                <h2>{labels.title}</h2>
                <Button className="btn-add-user" onClick={handleClickAddUser}>{labels.add}</Button>
            </div>

            <div className="rows">
                {adminData && adminData.length === 0 && <p className="empty-rows">Пока пусто</p>}
                {adminData && adminData.map((data, index) => (
                    <AdminEntity type={type} key={data._id ?? index} data={data} index={index} />
                ))}
            </div>
        </div>
    )
}

export const AdminData = styled(AdminDataContainer)`
    display: flex;
    flex-direction: column;
    gap: 16px;

    .section-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 12px;
    }

    h2 {
        font-size: 22px;
        font-weight: 700;
        letter-spacing: -0.01em;
    }

    .rows {
        display: flex;
        flex-direction: column;
        padding: 4px 20px;
        background-color: var(--surface);
        border: 1px solid var(--border);
        border-radius: var(--radius-lg);
    }

    .empty-rows {
        padding: 20px 0;
        font-size: 15px;
        color: var(--muted);
    }

    @media (max-width: 640px) {
        .rows {
            padding: 4px 14px;
        }
    }
`
