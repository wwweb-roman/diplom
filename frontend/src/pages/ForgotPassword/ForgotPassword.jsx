import styled from "styled-components"
import { useState } from "react"
import { useForm } from "react-hook-form"
import { yupResolver } from "@hookform/resolvers/yup"
import * as yup from "yup"
import { useNavigate } from "react-router"
import { requestPasswordReset } from "../../api"
import { ErrorMessage, FormAutocomplete } from "../../components"
import MailSVG from "../../assets/svg/mail.svg?react"
import { buildEmailSuggestions } from "../../utils"

const forgotSchema = yup.object().shape({
    email: yup
        .string()
        .trim()
        .required("Заполните e-mail")
        .email("Неверный e-mail")
        .max(100, "E-mail не длиннее 100 символов")
})

const ForgotPasswordContainer = ({ className }) => {
    const navigate = useNavigate()
    const [result, setResult] = useState(null)
    const [serverError, setServerError] = useState("")
    const [isSubmitting, setIsSubmitting] = useState(false)

    const {
        handleSubmit,
        control,
        formState: { errors }
    } = useForm({
        defaultValues: { email: "" },
        resolver: yupResolver(forgotSchema)
    })

    const onSubmit = async (data) => {
        if (isSubmitting) return

        setIsSubmitting(true)
        setServerError("")

        try {
            const response = await requestPasswordReset(data.email)

            if (response.error) {
                setServerError(response.error)
                return
            }

            setResult(response.data)
        } catch {
            setServerError("Не удалось отправить запрос. Попробуйте позже")
        } finally {
            setIsSubmitting(false)
        }
    }

    return (
        <div className={className}>
            <div className="auth-card">
                <h1>Восстановление пароля</h1>

                {result ? (
                    <>
                        <p className="auth-text" role="status">{result.message}</p>

                        {result.reset_url && (
                            <div className="test-panel">
                                <p className="test-title">Тестовый режим</p>
                                <p className="test-note">
                                    Письмо не отправляется (SMTP не настроен). Перейдите по ссылке, чтобы задать новый пароль:
                                </p>
                                <a className="primary-btn link-primary" href={result.reset_url}>
                                    Перейти к сбросу пароля
                                </a>
                            </div>
                        )}

                        <button type="button" className="secondary-btn" onClick={() => setResult(null)}>
                            Отправить ещё раз
                        </button>
                        <button type="button" className="link-btn" onClick={() => navigate("/login")}>
                            Вернуться ко входу
                        </button>
                    </>
                ) : (
                    <form className="auth-form" onSubmit={handleSubmit(onSubmit)} noValidate>
                        <p className="auth-text">
                            Укажите e-mail, который вы указывали при регистрации — мы пришлём ссылку для сброса пароля.
                        </p>

                        <div className="field">
                            <label htmlFor="forgot-email">E-mail</label>
                            <FormAutocomplete
                                control={control}
                                name="email"
                                id="forgot-email"
                                type="email"
                                autoComplete="email"
                                placeholder="name@example.com"
                                suggestions={buildEmailSuggestions}
                                listboxLabel="Домены e-mail"
                                icon={<MailSVG />}
                            />
                            {errors.email && <ErrorMessage errorMessage={errors.email.message} />}
                        </div>

                        {serverError && <p className="server-error" role="alert">{serverError}</p>}

                        <button type="submit" className="primary-btn" disabled={isSubmitting}>
                            {isSubmitting ? "Отправляем…" : "Отправить ссылку"}
                        </button>
                        <button type="button" className="link-btn" onClick={() => navigate("/login")}>
                            Вернуться ко входу
                        </button>
                    </form>
                )}
            </div>
        </div>
    )
}

export const ForgotPassword = styled(ForgotPasswordContainer)`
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

    .primary-btn,
    .secondary-btn {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 100%;
        height: 46px;
        padding: 0 20px;
        border-radius: 12px;
        font-size: 15px;
        font-weight: 600;
        cursor: pointer;
        text-decoration: none;
        transition: background-color 0.15s ease, border-color 0.15s ease;
    }

    .primary-btn {
        background-color: var(--accent);
        color: #fff;
    }

    .primary-btn:hover:not(:disabled) {
        background-color: var(--accent-hover);
    }

    .primary-btn:disabled {
        opacity: 0.55;
        cursor: default;
    }

    .secondary-btn {
        border: 1px solid var(--border-strong);
        background-color: var(--surface);
        color: var(--ink);
    }

    .secondary-btn:hover {
        border-color: var(--ink);
        background-color: var(--surface-muted);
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

    .test-panel {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 14px 16px;
        border: 1px dashed #e0b93a;
        border-radius: var(--radius-md);
        background-color: rgba(255, 212, 71, 0.18);
    }

    .test-title {
        font-size: 13px;
        font-weight: 700;
        color: #6b5300;
    }

    .test-note {
        font-size: 13px;
        line-height: 1.45;
        color: #6b5300;
    }

    @media (max-width: 640px) {
        padding: 20px 16px 48px;

        .auth-card {
            padding: 22px 18px;
        }
    }
`
