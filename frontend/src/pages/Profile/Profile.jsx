import styled from "styled-components"
import { useEffect, useState } from "react"
import { useForm } from "react-hook-form"
import { yupResolver } from "@hookform/resolvers/yup"
import * as yup from "yup"
import { useDispatch, useSelector } from "react-redux"
import { useNavigate } from "react-router"
import { putProfile, putProfilePassword, getOrders } from "../../api"
import { Loader, ErrorMessage, FormAutocomplete } from "../../components"
import UserSVG from "../../assets/svg/user.svg?react"
import { actionUser } from "../../actions"
import { selectorUser } from "../../selectors"
import { formatPrice, NAME_SUGGESTIONS } from "../../utils"

const ROLE_LABELS = {
    "0": "Администратор",
    "1": "Модератор",
    "2": "Покупатель"
}

const STATUS_LABELS = {
    new: "Новый",
    processing: "В обработке",
    done: "Выполнен",
    cancelled: "Отменён"
}

const formatDate = (value) => new Date(value).toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "long",
    year: "numeric"
})

const formatDateTime = (value) => new Date(value).toLocaleString("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
})

const nameSchema = yup.object().shape({
    name: yup
        .string()
        .trim()
        .required("Укажите имя")
        .matches(/^[a-zA-Zа-яА-ЯёЁ\s-]+$/, "Имя может содержать буквы, пробел и дефис")
        .min(2, "Слишком короткое имя")
        .max(100, "Слишком длинное имя")
})

const passwordSchema = yup.object().shape({
    current_password: yup
        .string()
        .required("Введите текущий пароль"),
    new_password: yup
        .string()
        .required("Введите новый пароль")
        .min(6, "Новый пароль должен быть от 6 до 60 символов")
        .max(60, "Новый пароль должен быть от 6 до 60 символов"),
    confirm_password: yup
        .string()
        .required("Повторите новый пароль")
        .oneOf([yup.ref("new_password")], "Пароли не совпадают")
})

const ProfileContainer = ({ className }) => {
    const dispatch = useDispatch()
    const navigate = useNavigate()
    const user = useSelector(selectorUser)

    const [nameNotice, setNameNotice] = useState("")
    const [nameError, setNameError] = useState("")
    const [nameSubmitting, setNameSubmitting] = useState(false)

    const [passwordNotice, setPasswordNotice] = useState("")
    const [passwordError, setPasswordError] = useState("")
    const [passwordSubmitting, setPasswordSubmitting] = useState(false)

    const [orders, setOrders] = useState([])
    const [ordersLoading, setOrdersLoading] = useState(true)

    const nameForm = useForm({
        defaultValues: { name: user?.name || "" },
        resolver: yupResolver(nameSchema)
    })
    const passwordForm = useForm({
        defaultValues: { current_password: "", new_password: "", confirm_password: "" },
        resolver: yupResolver(passwordSchema)
    })

    useEffect(() => {
        if (!user) {
            navigate("/login")
            return
        }

        let cancelled = false

        getOrders()
            .then((result) => {
                if (cancelled) return
                if (result.status === 401) {
                    localStorage.removeItem("user")
                    dispatch(actionUser(null))
                    navigate("/login")
                    return
                }
                if (!result.error) setOrders(result.data)
            })
            .catch(() => {})
            .finally(() => {
                if (!cancelled) setOrdersLoading(false)
            })

        return () => {
            cancelled = true
        }
    }, [user, dispatch, navigate])

    const handleUnauthorized = () => {
        localStorage.removeItem("user")
        dispatch(actionUser(null))
        navigate("/login")
    }

    const onSaveName = async (data) => {
        if (nameSubmitting) return
        setNameSubmitting(true)
        setNameError("")
        setNameNotice("")

        try {
            const result = await putProfile({ name: data.name })

            if (result.status === 401) {
                handleUnauthorized()
                return
            }
            if (result.error) {
                setNameError(result.error)
                return
            }

            dispatch(actionUser(result.data))
            localStorage.setItem("user", JSON.stringify(result.data))
            nameForm.reset({ name: result.data.name })
            setNameNotice("Имя сохранено")
        } catch {
            setNameError("Не удалось сохранить имя. Попробуйте позже")
        } finally {
            setNameSubmitting(false)
        }
    }

    const onChangePassword = async (data) => {
        if (passwordSubmitting) return
        setPasswordSubmitting(true)
        setPasswordError("")
        setPasswordNotice("")

        try {
            const result = await putProfilePassword({
                current_password: data.current_password,
                new_password: data.new_password
            })

            if (result.status === 401) {
                handleUnauthorized()
                return
            }
            if (result.error) {
                setPasswordError(result.error)
                return
            }

            passwordForm.reset({ current_password: "", new_password: "", confirm_password: "" })
            setPasswordNotice("Пароль изменён")
        } catch {
            setPasswordError("Не удалось изменить пароль. Попробуйте позже")
        } finally {
            setPasswordSubmitting(false)
        }
    }

    if (!user) {
        return <div className={className}><Loader /></div>
    }

    const recentOrders = orders.slice(0, 3)
    const nameErrors = nameForm.formState.errors
    const passwordErrors = passwordForm.formState.errors

    return (
        <div className={className}>
            <h1>Профиль</h1>

            <div className="profile-layout">
                <div className="column">
                    <section className="card profile-summary">
                        <div className="avatar" aria-hidden="true">{user.name?.trim().charAt(0).toUpperCase()}</div>
                        <div className="summary-info">
                            <p className="name">{user.name}</p>
                            <p className="login">@{user.login}</p>
                            <p className="meta">
                                <span className="role-chip">{ROLE_LABELS[String(user.role)] || "Покупатель"}</span>
                                {user.createdAt && <span>На сайте с {formatDate(user.createdAt)}</span>}
                            </p>
                        </div>
                    </section>

                    <section className="card">
                        <h2>Личные данные</h2>
                        <form className="form" onSubmit={nameForm.handleSubmit(onSaveName)} noValidate>
                            <div className="field">
                                <label htmlFor="profile-name">Имя</label>
                                <FormAutocomplete
                                    control={nameForm.control}
                                    name="name"
                                    id="profile-name"
                                    type="text"
                                    autoComplete="name"
                                    suggestions={NAME_SUGGESTIONS}
                                    listboxLabel="Имена"
                                    icon={<UserSVG />}
                                />
                                {nameErrors.name && <ErrorMessage errorMessage={nameErrors.name.message} />}
                            </div>
                            <div className="field">
                                <label htmlFor="profile-login">Логин</label>
                                <input id="profile-login" type="text" value={user.login} disabled readOnly />
                                <p className="hint">Логин используется для входа и не меняется</p>
                            </div>

                            {nameError && <p className="form-error" role="alert">{nameError}</p>}
                            {nameNotice && <p className="form-notice" role="status">{nameNotice}</p>}

                            <button type="submit" className="primary-btn" disabled={nameSubmitting}>
                                {nameSubmitting ? "Сохраняем…" : "Сохранить имя"}
                            </button>
                        </form>
                    </section>

                    <section className="card">
                        <h2>Смена пароля</h2>
                        <form className="form" onSubmit={passwordForm.handleSubmit(onChangePassword)} noValidate>
                            <div className="field">
                                <label htmlFor="current-password">Текущий пароль</label>
                                <input id="current-password" type="password" autoComplete="current-password" {...passwordForm.register("current_password")} />
                                {passwordErrors.current_password && <ErrorMessage errorMessage={passwordErrors.current_password.message} />}
                            </div>
                            <div className="field">
                                <label htmlFor="new-password">Новый пароль</label>
                                <input id="new-password" type="password" autoComplete="new-password" {...passwordForm.register("new_password")} />
                                {passwordErrors.new_password && <ErrorMessage errorMessage={passwordErrors.new_password.message} />}
                            </div>
                            <div className="field">
                                <label htmlFor="confirm-password">Повторите новый пароль</label>
                                <input id="confirm-password" type="password" autoComplete="new-password" {...passwordForm.register("confirm_password")} />
                                {passwordErrors.confirm_password && <ErrorMessage errorMessage={passwordErrors.confirm_password.message} />}
                            </div>

                            {passwordError && <p className="form-error" role="alert">{passwordError}</p>}
                            {passwordNotice && <p className="form-notice" role="status">{passwordNotice}</p>}

                            <button type="submit" className="primary-btn" disabled={passwordSubmitting}>
                                {passwordSubmitting ? "Сохраняем…" : "Изменить пароль"}
                            </button>
                        </form>
                    </section>
                </div>

                <section className="card orders-card">
                    <div className="orders-head">
                        <h2>Последние заказы</h2>
                        {orders.length > 0 && (
                            <button type="button" className="link-btn" onClick={() => navigate("/orders")}>Все заказы</button>
                        )}
                    </div>

                    {ordersLoading ? (
                        <p className="hint">Загружаем заказы…</p>
                    ) : recentOrders.length === 0 ? (
                        <p className="hint">Заказов пока нет. Оформите первый заказ — он появится здесь.</p>
                    ) : (
                        <ul className="orders-list">
                            {recentOrders.map(order => (
                                <li key={order._id} className="order-row">
                                    <div>
                                        <p className="order-number">Заказ №{order._id}</p>
                                        <p className="order-date">{formatDateTime(order.createdAt)}</p>
                                    </div>
                                    <p className={`order-status status-${order.status}`}>{STATUS_LABELS[order.status] || order.status}</p>
                                    <p className="order-total">{formatPrice(order.total)}</p>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            </div>
        </div>
    )
}

export const Profile = styled(ProfileContainer)`
    width: 100%;
    max-width: var(--container);
    margin: 0 auto;
    padding: 28px 24px 64px;
    position: relative;
    min-height: 60vh;
    display: flex;
    flex-direction: column;
    gap: 20px;

    h1 {
        font-size: 34px;
        font-weight: 800;
        letter-spacing: -0.02em;
        line-height: 1.1;
    }

    .profile-layout {
        display: grid;
        grid-template-columns: minmax(0, 480px) minmax(0, 1fr);
        gap: 24px;
        align-items: start;
    }

    .column {
        display: flex;
        flex-direction: column;
        gap: 20px;
        min-width: 0;
    }

    .card {
        display: flex;
        flex-direction: column;
        gap: 16px;
        padding: 24px;
        background-color: var(--surface);
        border: 1px solid var(--border);
        border-radius: var(--radius-lg);
        min-width: 0;
    }

    .card h2 {
        font-size: 18px;
        font-weight: 700;
        letter-spacing: -0.005em;
    }

    .profile-summary {
        flex-direction: row;
        align-items: center;
        gap: 18px;
    }

    .avatar {
        width: 68px;
        height: 68px;
        flex-shrink: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 50%;
        background-color: var(--accent-tint);
        color: var(--accent);
        font-size: 28px;
        font-weight: 800;
    }

    .summary-info {
        display: flex;
        flex-direction: column;
        gap: 4px;
        min-width: 0;
    }

    .name {
        font-size: 22px;
        font-weight: 700;
        line-height: 1.2;
        overflow-wrap: anywhere;
    }

    .login {
        font-size: 14px;
        color: var(--muted);
    }

    .meta {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px 12px;
        margin-top: 4px;
        font-size: 13px;
        color: var(--muted);
    }

    .role-chip {
        padding: 3px 10px;
        border-radius: 999px;
        background-color: var(--accent-tint);
        color: var(--accent);
        font-size: 12px;
        font-weight: 600;
    }

    .form {
        display: flex;
        flex-direction: column;
        gap: 14px;
    }

    .field {
        display: flex;
        flex-direction: column;
        gap: 6px;
    }

    .field label {
        font-size: 13px;
        font-weight: 600;
    }

    .field input {
        width: 100%;
        height: 44px;
        padding: 0 12px;
        border: 1px solid var(--border-strong);
        border-radius: var(--radius-sm);
        background-color: #fff;
        font-size: 15px;
        color: var(--ink);
        transition: border-color 0.15s ease, box-shadow 0.15s ease;
    }

    .field input:focus {
        outline: 0;
        border-color: var(--accent);
        box-shadow: 0 0 0 3px rgba(14, 92, 68, 0.14);
    }

    .field input:disabled {
        background-color: var(--surface-muted);
        color: var(--muted);
        cursor: not-allowed;
    }

    .hint {
        font-size: 13px;
        line-height: 1.45;
        color: var(--muted);
    }

    .form-error {
        padding: 10px 12px;
        border-radius: var(--radius-sm);
        background-color: var(--danger-tint);
        color: var(--danger);
        font-size: 14px;
        line-height: 1.4;
    }

    .form-notice {
        padding: 10px 12px;
        border-radius: var(--radius-sm);
        background-color: var(--accent-tint);
        color: var(--accent);
        font-size: 14px;
        font-weight: 500;
        line-height: 1.4;
    }

    .primary-btn {
        align-self: flex-start;
        height: 44px;
        padding: 0 20px;
        border-radius: 12px;
        background-color: var(--accent);
        color: #fff;
        font-size: 14px;
        font-weight: 600;
        cursor: pointer;
        transition: background-color 0.15s ease;
    }

    .primary-btn:hover:not(:disabled) {
        background-color: var(--accent-hover);
    }

    .primary-btn:disabled {
        opacity: 0.5;
        cursor: default;
    }

    .orders-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
    }

    .link-btn {
        color: var(--accent);
        font-size: 14px;
        font-weight: 600;
        cursor: pointer;
    }

    .link-btn:hover {
        text-decoration: underline;
    }

    .orders-list {
        list-style: none;
        display: flex;
        flex-direction: column;
        gap: 10px;
    }

    .order-row {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 10px 14px;
        padding: 12px 14px;
        border-radius: var(--radius-md);
        background-color: var(--surface-muted);
    }

    .order-row > div {
        margin-right: auto;
    }

    .order-number {
        font-size: 14px;
        font-weight: 600;
    }

    .order-date {
        font-size: 12px;
        color: var(--muted);
    }

    .order-status {
        padding: 3px 10px;
        border-radius: 999px;
        font-size: 12px;
        font-weight: 600;
        white-space: nowrap;
        background-color: var(--accent-tint);
        color: var(--accent);
    }

    .status-processing {
        background-color: #fff3c4;
        color: #6b5300;
    }

    .status-done {
        background-color: #e4f3e7;
        color: #1e6b3a;
    }

    .status-cancelled {
        background-color: var(--danger-tint);
        color: var(--danger);
    }

    .order-total {
        font-size: 15px;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
    }

    @media (max-width: 960px) {
        .profile-layout {
            grid-template-columns: 1fr;
        }
    }

    @media (max-width: 640px) {
        padding: 20px 16px 48px;

        h1 {
            font-size: 28px;
        }

        .card {
            padding: 18px 16px;
        }

        .avatar {
            width: 56px;
            height: 56px;
            font-size: 24px;
        }

        .name {
            font-size: 20px;
        }

        .primary-btn {
            width: 100%;
        }
    }
`
