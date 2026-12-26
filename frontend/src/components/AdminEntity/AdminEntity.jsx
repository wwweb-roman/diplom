import styled from "styled-components"
import EditSVG from "../../assets/svg/edit.svg?react"
import DeleteSVG from "../../assets/svg/delete.svg?react"
import IdSvg from "../../assets/svg/id.svg?react"
import { useDispatch } from "react-redux"
import { actionActiveEditableContent, actionAdminData, actionGlobalError, actionShowModalAdmin, actionUser } from "../../actions"
import { deleteAdminData } from "../../api"
import { useNavigate } from "react-router"

const AdminEntityContainer = ({ className, data, type, index }) => {
    const dispatch = useDispatch()
    const navigate = useNavigate()

    const title = data.name || data.title

    const handleEditData = () => {
        dispatch(actionShowModalAdmin(true))
        // Хеш пароля не приходит с сервера — добавляем пустое поле, чтобы можно было задать новый пароль
        if (type === "users") {
            dispatch(actionActiveEditableContent({ ...data, password: "" }))
        } else {
            dispatch(actionActiveEditableContent(data))
        }
    }

    const handleDeleteData = () => {
        deleteAdminData(type, data._id).then(loaded => {
            const { error, data, status } = loaded
            if (status === 401) {
                localStorage.removeItem("user")
                dispatch(actionUser(null))
                navigate("/login")
                return
            }
            if (error) {
                dispatch(actionGlobalError(error))
                navigate("/errors")
                return
            }

            dispatch(actionAdminData(data))
        })
    }

    return (
        <div className={className}>
            <p className="index">{index + 1}</p>
            <p className="name">{title}</p>
            <span className="identificator">
                <IdSvg aria-hidden="true" />
                {data._id}
            </span>
            <div className="actions">
                <button
                    type="button"
                    className="icon-btn"
                    onClick={handleEditData}
                    aria-label={`Редактировать: ${title}`}
                >
                    <EditSVG />
                </button>
                <button
                    type="button"
                    className="icon-btn danger"
                    onClick={handleDeleteData}
                    aria-label={`Удалить: ${title}`}
                >
                    <DeleteSVG />
                </button>
            </div>
        </div>
    )
}

export const AdminEntity = styled(AdminEntityContainer)`
    display: flex;
    align-items: center;
    gap: 16px;
    padding: 12px 0;
    border-bottom: 1px solid var(--border);

    &:last-child {
        border-bottom: 0;
    }

    .index {
        width: 24px;
        flex-shrink: 0;
        font-size: 13px;
        color: var(--muted);
        font-variant-numeric: tabular-nums;
    }

    .name {
        flex: 1;
        min-width: 0;
        font-weight: 500;
        overflow-wrap: anywhere;
    }

    .identificator {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 3px 8px;
        border-radius: 8px;
        background-color: var(--surface-muted);
        color: var(--muted);
        font-size: 12px;
        line-height: 1.5;
        white-space: nowrap;
    }

    .identificator svg {
        width: 14px;
        height: 14px;
        fill: currentColor;
    }

    .identificator svg path {
        fill: currentColor;
    }

    .actions {
        display: flex;
        gap: 6px;
        flex-shrink: 0;
    }

    .icon-btn {
        width: 34px;
        height: 34px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border-radius: 10px;
        color: var(--muted);
        cursor: pointer;
        transition: background-color 0.15s ease, color 0.15s ease;
    }

    .icon-btn:hover {
        background-color: var(--accent-tint);
        color: var(--accent);
    }

    .icon-btn.danger:hover {
        background-color: var(--danger-tint);
        color: var(--danger);
    }

    .icon-btn svg {
        width: 18px;
        height: 18px;
        fill: currentColor;
    }

    .icon-btn svg path {
        fill: currentColor;
    }

    @media (max-width: 640px) {
        gap: 10px;

        .identificator {
            display: none;
        }
    }
`
