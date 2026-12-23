import styled from "styled-components"
import { useEffect, useState } from "react"
import { useForm } from "react-hook-form"
import { yupResolver } from "@hookform/resolvers/yup"
import * as yup from "yup"
import { useNavigate, useSearchParams } from "react-router"
import { getPasswordResetInfo, resetPassword } from "../../api"
import { ErrorMessage, Loader } from "../../components"

const resetSchema = yup.object().shape({
    new_password: yup
        .string()
        .required("Введите новый пароль")
        .min(6, "Пароль должен быть от 6 до 60 символов")
        .max(60, "Пароль должен быть от 6 до 60 символов"),
    confirm_password: yup
        .string()
        .required("Повторите новый пароль")
        .oneOf([yup.ref("new_password")], "Пароли не совпадают")
})

const ResetPasswordContainer = ({ className }) => {
    const navigate = useNavigate()
    const [searchParams] = useSearchParams()
    const token = searchParams.get("token") || ""

    const [state, setState] = useState({ token: null, info: null, error: "", isLoading: true })
    const [isSubmitting, setIsSubmitting] = useState(false)
    const [serverError, setServerError] = useState("")
    const [isDone, setIsDone] = useState(false)

    const {
        register,
        handleSubmit,
        formState: { errors }
    } = useForm({
        defaultValues: { new_password: "", confirm_password: "" },
        resolver: yupResolver(resetSchema)
    })

    useEffect(() => {
        if (!token) return

        let cancelled = false

        getPasswordResetInfo(token)
            .then((result) => {
                if (cancelled) return
                if (result.error) {
                    setState({ token, info: null, error: result.error, isLoading: false })
                    return
                }
                setState({ token, info: result.data, error: "", isLoading: false })
            })
            .catch(() => {
                if (!cancelled) {
                    setState({ token, info: null, error: "Не удалось проверить ссылку", isLoading: false })
                }
            })

        return () => {
            cancelled = true
        }
    }, [token])

    const onSubmit = async (data) => {
        if (isSubmitting) return

        setIsSubmitting(true)
        setServerError("")

        try {
            const result = await resetPassword(token, { new_password: data.new_password })

            if (result.error) {
                setServerError(result.error)
                return
            }

            setIsDone(true)
        } catch {
            setServerError("Не удалось изменить пароль. Попробуйте позже")
        } finally {
            setIsSubmitting(false)
        }
    }

    const renderInvalid = (message) => (
        <div className={className}>
            <div className="auth-card">
                <div className="result-icon decline" aria-hidden="true">!</div>
                <h1>Ссылка недействительна</h1>
                <p className="auth-text">{message}</p>
                <button type="button" className="primary-btn" onClick={() => navigate("/forgot-password")}>
                    Запросить новую ссылку
                </button>
                <button type="button" className="link-btn" onClick={() => navigate("/login")}>
                    Вернуться ко входу
                </button>
            </div>
        </div>
    )

    const invalidMessage = "Ссылка недействительна или устарела"

    if (!token) {
        return renderInvalid(`${invalidMessage}. Запросите новую ссылку для сброса пароля.`)
    }

    const isCurrent = state.token === token && !state.isLoading
    if (!isCurrent) {
        return <div className={className}><Loader /></div>
    }

    if (state.error) {
        return renderInvalid(`${state.error}. Запросите новую ссылку для сброса пароля.`)
    }

    if (isDone) {
        return (
            <div className={className}>
                <div className="auth-card">
                    <div className="result-icon" aria-hidden="true">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M5 12.5l4.2 4.2L19 7" />
                        </svg>
                    </div>
                    <h1>Пароль изменён</h1>
                    <p className="auth-text">Теперь войдите в аккаунт с новым паролем.</p>
                    <button type="button" className="primary-btn" onClick={() => navigate("/login")}>
                        Войти
                    </button>
                </div>
            </div>
        )
    }

    const { info } = state

    return (
        <div className={className}>
            <div className="auth-card">
                <h1>Новый пароль</h1>
                <p className="auth-text">
                    Здравствуйте, {info.name} (@{info.login}). Придумайте новый пароль для входа.
                </p>

                <form className="auth-form" onSubmit={handleSubmit(onSubmit)} noValidate>
                    <div className="field">
                        <label htmlFor="reset-new-password">Новый пароль</label>
                        <input
                            id="reset-new-password"
                            type="password"
                            autoComplete="new-password"
                            placeholder="От 6 до 60 символов"
                            {...register("new_password")}
                        />
                        {errors.new_password && <ErrorMessage errorMessage={errors.new_password.message} />}
                    </div>

                    <div className="field">
                        <label htmlFor="reset-confirm-password">Повторите пароль</label>
                        <input
                            id="reset-confirm-password"
                            type="password"
                            autoComplete="new-password"
                            placeholder="Ещё раз"
                            {...register("confirm_password")}
                        />
                        {errors.confirm_password && <ErrorMessage errorMessage={errors.confirm_password.message} />}
                    </div>

                    {serverError && <p className="server-error" role="alert">{serverError}</p>}

                    <button type="submit" className="primary-btn" disabled={isSubmitting}>
                        {isSubmitting ? "Сохраняем…" : "Сохранить пароль"}
                    </button>
                </form>

                <button type="button" className="link-btn" onClick={() => navigate("/forgot-password")}>
                    Запросить новую ссылку
                </button>
                <button type="button" className="link-btn" onClick={() => navigate("/login")}>
                    Вернуться ко входу
                </button>
            </div>
        </div>
    )
}

export const ResetPassword = styled(ResetPasswordContainer)`
    width: 100%;
    max-width: 480px;
    margin: 0 auto;
    padding: 40px 24px 64px;

    .auth-card {
        display: flex;
        flex-direction: column;
        gap: 16px;
        padding: 32px;
        background-color: var(--surface);
        border: 1px solid var(--border);
        border-radius: 24px;
        box-shadow: var(--shadow-card);
    }

    h1 {
        font-size: 24px;
        font-weight: 800;
        letter-spacing: -0.015em;
        line-height: 1.2;
        text-align: center;
    }

    .auth-text {
        font-size: 14px;
        line-height: 1.55;
        color: var(--muted);
        text-align: center;
    }

    .auth-form {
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
        height: 46px;
        padding: 0 14px;
        border: 1px solid var(--border-strong);
        border-radius: 12px;
        background-color: #fff;
        color: var(--ink);
        font-size: 15px;
        transition: border-color 0.15s ease, box-shadow 0.15s ease;
    }

    .field input::placeholder {
        color: var(--muted);
        opacity: 0.75;
    }

    .field input:focus {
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

    .result-icon {
        align-self: center;
        width: 56px;
        height: 56px;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 50%;
        background-color: var(--accent-tint);
        color: var(--accent);
        font-size: 28px;
        font-weight: 700;
        line-height: 1;
    }

    .result-icon svg {
        width: 28px;
        height: 28px;
    }

    .result-icon.decline {
        background-color: var(--danger-tint);
        color: var(--danger);
    }

    .primary-btn {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 100%;
        height: 46px;
        padding: 0 20px;
        border-radius: 12px;
        background-color: var(--accent);
        color: #fff;
        font-size: 15px;
        font-weight: 600;
        cursor: pointer;
        transition: background-color 0.15s ease;
    }

    .primary-btn:hover:not(:disabled) {
        background-color: var(--accent-hover);
    }

    .primary-btn:disabled {
        opacity: 0.55;
        cursor: default;
    }

    .link-btn {
        color: var(--accent);
        font-size: 14px;
        font-weight: 600;
        cursor: pointer;
        text-align: center;
    }

    .link-btn:hover {
        text-decoration: underline;
    }

    @media (max-width: 640px) {
        padding: 20px 16px 48px;

        .auth-card {
            padding: 22px 18px;
        }
    }
`
