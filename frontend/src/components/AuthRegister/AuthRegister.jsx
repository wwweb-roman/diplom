import styled from "styled-components"
import { useNavigate, useLocation } from "react-router"
import { ErrorMessage } from "../ErrorMessage/ErrorMessage"
import { getBasket, postAuth, postRegistr } from "../../api"
import { useDispatch } from "react-redux"
import { actionBasket, actionGlobalError, actionUser } from "../../actions"
import { useState } from "react"

const AUTH_ERROR_MESSAGES = {
    "Invalid login or password": "Неверный логин или пароль",
    "Login already exists": "Пользователь с таким логином уже зарегистрирован",
    "Password is empty": "Введите пароль"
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
        formState: { errors }
    } = formHook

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

            const basketResponse = await getBasket(loaded.data._id)
            if (basketResponse.error) {
                dispatch(actionGlobalError(basketResponse.error))
                navigate("/errors")
                return
            }

            dispatch(actionBasket(basketResponse.data))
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
                    <input id="auth-name" type="text" autoComplete="name" {...register("name")} />
                    {errors.name && <ErrorMessage errorMessage={errors.name.message} />}
                </div>}

                <div className="block-label-inp">
                    <label htmlFor="auth-login">Логин</label>
                    <input id="auth-login" type="text" autoComplete="username" {...register("login")} />
                    {errors.login && <ErrorMessage errorMessage={errors.login.message} />}
                </div>

                <div className="block-label-inp">
                    <label htmlFor="auth-password">Пароль</label>
                    <input id="auth-password" type="password" autoComplete={isRegistration ? "new-password" : "current-password"} {...register("password")} />
                    {errors.password && <ErrorMessage errorMessage={errors.password.message} />}
                </div>

                {serverError && <p className="server-error" role="alert">{serverError}</p>}

                <div className="block-action">
                    <button type="submit" disabled={isLoading}>{btnTitle}</button>
                    <p onClick={() => navigate(`/${pageToOtherForm}`)} className="link-redirect">{linkTitle}</p>
                </div>
            </form>
        </div>
    )
}

export const AuthRegister = styled(AuthRegisterContainer)`

    width: 100%;
    height: 80vh;
    border-radius: 20px;
    display: flex;
    align-items: center;
    justify-content: center;

    form {
        border-radius: 20px;
        padding: 20px 40px;
        display: flex;
        flex-direction: column;
        justify-content: center;
        align-items: center;
        gap: 20px; 
        width: 450px;
        height: auto;
        background-color: white;
    }

    .form-title {
        font-size: 22px;
    }

    .block-label-inp {
        width: 100%;
        display: flex;
        flex-direction: column;
        gap: 10px;
    }
    
    label {
        font-size: 18px;
        font-weight: 600;
    }
        
    input {
        margin: 0px 10px;
        font-size: 16px;
        padding: 5px 17px;
        border-radius: 10px;
        border: 2px solid silver;
    }

    input:focus {
        outline: 0;
        border: 2px solid white;
        box-shadow: 1px 1px 10px #005bff;
    }

    .server-error {
        width: 100%;
        padding: 8px 12px;
        border-radius: 10px;
        background-color: #fdecec;
        color: #c62828;
        font-size: 14px;
        text-align: center;
    }

    .block-action {
        padding: 0 10px;
        width: 100%;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 10px;
    }

    button {
        width: 100%;
        background-color: #005bff;
        color: #fff;
        font-size: 18px;
        padding: 5px;
        border: 0;
        border-radius: 50px;
        cursor: pointer;
    }

    button:disabled {
        opacity: 0.6;
        cursor: default;
    }

    .link-redirect {
        text-decoration: underline;
        cursor: pointer;
    }
`
