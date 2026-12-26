import styled from "styled-components"
import { useNavigate, useLocation } from "react-router"
import { ErrorMessage } from "../ErrorMessage/ErrorMessage"
import { FormAutocomplete } from "../AutocompleteInput/AutocompleteInput"
import { PasswordInput } from "../PasswordInput/PasswordInput"
import { getBasket, getFavorites, postAuth, postRegistr } from "../../api"
import { useDispatch } from "react-redux"
import { actionBasket, actionFavorites, actionGlobalError, actionUser } from "../../actions"
import { useState } from "react"
import UserSVG from "../../assets/svg/user.svg?react"
import MailSVG from "../../assets/svg/mail.svg?react"
import {
    NAME_SUGGESTIONS,
    buildEmailSuggestions,
    readSavedLogins,
    rememberLogin
} from "../../utils"

const AUTH_ERROR_MESSAGES = {
    "Invalid login or password": "Неверный логин или пароль",
    "Login already exists": "Пользователь с таким логином уже зарегистрирован",
    "Email already exists": "Пользователь с таким e-mail уже зарегистрирован",
    "Invalid email": "Укажите корректный e-mail",
    "Invalid name": "Неверное имя. Допускаются буквы, пробел и дефис",
    "Invalid login": "Неверный логин. Допускаются буквы, цифры и подчёркивание, от 3 до 20 символов",
    "Password is empty": "Введите пароль",
    "Password must be from 6 to 60 characters": "Пароль должен быть от 6 до 60 символов"
}

const getAuthErrorMessage = (error) => AUTH_ERROR_MESSAGES[error] || "Не удалось выполнить запрос. Попробуйте позже"

const AuthRegisterContainer = ({ className, htmlInfo, formHook }) => {
    const navigate = useNavigate()
    const location = useLocation()
    const dispatch = useDispatch()
    const [isLoading, setIsLoading] = useState(false)
    const [serverError, setServerError] = useState("")
    const { formTitle, btnTitle, pageToOtherForm, linkTitle } = htmlInfo

    const isRegistration = location.pathname === "/registration"

    const {
        register,
        handleSubmit,
        control,
        formState: { errors }
    } = formHook
    const savedLogins = readSavedLogins()

    const onSubmit = async (data) => {
        setIsLoading(true)
        setServerError("")

        try {
            const authRequest = isRegistration ? postRegistr : postAuth
            const loaded = await authRequest(data)

            if (loaded.error) {
                setServerError(getAuthErrorMessage(loaded.error))
                return
            }

            dispatch(actionUser(loaded.data))
            localStorage.setItem("user", JSON.stringify(loaded.data))
            rememberLogin(loaded.data.login || data.login)

            const basketResponse = await getBasket(loaded.data._id)
            if (basketResponse.status === 401) {
                // Cookie сессии не сохранилась (например, API на другом сайте) — не показываем страницу ошибки
                localStorage.removeItem("user")
                dispatch(actionUser(null))
                setServerError("Не удалось сохранить сессию. Попробуйте войти ещё раз")
                return
            }
            if (basketResponse.error) {
                dispatch(actionGlobalError(basketResponse.error))
                navigate("/errors")
                return
            }

            dispatch(actionBasket(basketResponse.data))

            const favoritesResponse = await getFavorites()
            if (!favoritesResponse.error && favoritesResponse.data) {
                dispatch(actionFavorites(favoritesResponse.data.ids))
            }

            navigate("/")
        } catch {
            setServerError("Не удалось выполнить запрос. Попробуйте позже")
        } finally {
            setIsLoading(false)
        }
    }

    return (
        <div className={className}>
            <form className="form-login" onSubmit={handleSubmit(onSubmit)} noValidate>
                <p className="form-title">{formTitle}</p>

                {isRegistration && <div className="block-label-inp">
                    <label htmlFor="auth-name">Имя</label>
                    <FormAutocomplete
                        control={control}
                        name="name"
                        id="auth-name"
                        type="text"
                        autoComplete="name"
                        suggestions={NAME_SUGGESTIONS}
                        listboxLabel="Имена"
                        icon={<UserSVG />}
                    />
                    {errors.name && <ErrorMessage errorMessage={errors.name.message} />}
                </div>}

                <div className="block-label-inp">
                    <label htmlFor="auth-login">{isRegistration ? "Логин" : "Логин или e-mail"}</label>
                    <FormAutocomplete
                        control={control}
                        name="login"
                        id="auth-login"
                        type="text"
                        autoComplete="username"
                        suggestions={isRegistration ? [] : savedLogins}
                        minChars={isRegistration ? 1 : 0}
                        listboxLabel="Сохранённые логины"
                        icon={<UserSVG />}
                    />
                    {errors.login && <ErrorMessage errorMessage={errors.login.message} />}
                </div>

                {isRegistration && <div className="block-label-inp">
                    <label htmlFor="auth-email">E-mail</label>
                    <FormAutocomplete
                        control={control}
                        name="email"
                        id="auth-email"
                        type="email"
                        autoComplete="email"
                        suggestions={buildEmailSuggestions}
                        listboxLabel="Домены e-mail"
                        icon={<MailSVG />}
                    />
                    {errors.email && <ErrorMessage errorMessage={errors.email.message} />}
                </div>}

                <div className="block-label-inp">
                    <label htmlFor="auth-password">Пароль</label>
                    <PasswordInput
                        id="auth-password"
                        autoComplete={isRegistration ? "new-password" : "current-password"}
                        {...register("password")}
                    />
                    {errors.password && <ErrorMessage errorMessage={errors.password.message} />}
                </div>

                {serverError && <p className="server-error" role="alert">{serverError}</p>}

                <div className="block-action">
                    <button type="submit" disabled={isLoading}>{btnTitle}</button>
                    <button type="button" onClick={() => navigate(`/${pageToOtherForm}`)} className="link-redirect">
                        {linkTitle}
                    </button>
                    {htmlInfo.forgotPassword && (
                        <button type="button" onClick={() => navigate("/forgot-password")} className="link-forgot">
                            Забыли пароль?
                        </button>
                    )}
                </div>
            </form>
        </div>
    )
}

export const AuthRegister = styled(AuthRegisterContainer)`
    width: 100%;
    max-width: var(--container);
    margin: 0 auto;
    padding: 40px 24px 64px;
    display: flex;
    align-items: center;
    justify-content: center;

    form {
        width: 100%;
        max-width: 420px;
        padding: 32px;
        display: flex;
        flex-direction: column;
        gap: 18px;
        background-color: var(--surface);
        border: 1px solid var(--border);
        border-radius: 24px;
        box-shadow: var(--shadow-card);
    }

    .form-title {
        font-size: 26px;
        font-weight: 800;
        letter-spacing: -0.015em;
        text-align: center;
    }

    .block-label-inp {
        display: flex;
        flex-direction: column;
        gap: 6px;
    }

    label {
        font-size: 14px;
        font-weight: 600;
    }

    input {
        height: 46px;
        padding: 0 14px;
        border: 1px solid var(--border-strong);
        border-radius: 12px;
        background-color: #fff;
        font-size: 15px;
        transition: border-color 0.15s ease, box-shadow 0.15s ease;
    }

    input:focus {
        outline: 0;
        border-color: var(--accent);
        box-shadow: 0 0 0 3px rgba(14, 92, 68, 0.14);
    }

    .server-error {
        padding: 10px 12px;
        border-radius: var(--radius-sm);
        background-color: var(--danger-tint);
        color: var(--danger);
        font-size: 14px;
        line-height: 1.4;
        text-align: center;
    }

    .block-action {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 12px;
        margin-top: 4px;
    }

    button[type="submit"] {
        width: 100%;
        height: 46px;
        border-radius: 12px;
        background-color: var(--accent);
        color: #fff;
        font-size: 15px;
        font-weight: 600;
        cursor: pointer;
        transition: background-color 0.15s ease;
    }

    button[type="submit"]:hover:not(:disabled) {
        background-color: var(--accent-hover);
    }

    button[type="submit"]:disabled {
        opacity: 0.6;
        cursor: default;
    }

    .link-redirect {
        font-size: 14px;
        font-weight: 500;
        color: var(--accent);
        cursor: pointer;
    }

    .link-redirect:hover {
        text-decoration: underline;
    }

    .link-forgot {
        font-size: 13px;
        font-weight: 500;
        color: var(--muted);
        cursor: pointer;
        transition: color 0.15s ease;
    }

    .link-forgot:hover {
        color: var(--accent);
        text-decoration: underline;
    }
`
