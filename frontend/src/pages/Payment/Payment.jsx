import styled from "styled-components"
import { useEffect, useState } from "react"
import { useForm } from "react-hook-form"
import { yupResolver } from "@hookform/resolvers/yup"
import * as yup from "yup"
import { useDispatch, useSelector } from "react-redux"
import { useNavigate, useParams } from "react-router"
import { getPayment, payPayment, createPayment } from "../../api"
import { Loader, ErrorMessage } from "../../components"
import { actionUser } from "../../actions"
import { selectorUser } from "../../selectors"
import { formatPrice } from "../../utils"

const TEST_EXPIRY = "12/39"
const TEST_CVC = "123"
const TEST_CARDS = [
    { number: "4242 4242 4242 4242", label: "Успешная оплата", tone: "success" },
    { number: "4000 0000 0000 0002", label: "Отказ банка", tone: "decline" }
]

const luhnCheck = (digits) => {
    let sum = 0
    let shouldDouble = false
    for (let i = digits.length - 1; i >= 0; i -= 1) {
        let digit = Number(digits[i])
        if (shouldDouble) {
            digit *= 2
            if (digit > 9) digit -= 9
        }
        sum += digit
        shouldDouble = !shouldDouble
    }
    return sum % 10 === 0
}

const paymentSchema = yup.object().shape({
    card_number: yup
        .string()
        .required("Введите номер карты")
        .test("card-number", "Неверный номер карты", (value) => {
            const digits = (value || "").replace(/[\s-]/g, "")
            return /^\d{16}$/.test(digits) && luhnCheck(digits)
        }),
    expiry: yup
        .string()
        .trim()
        .required("Введите срок действия в формате ММ/ГГ")
        .matches(/^(0[1-9]|1[0-2])\/\d{2}$/, "Введите срок действия в формате ММ/ГГ"),
    cvc: yup
        .string()
        .trim()
        .required("Введите CVC")
        .matches(/^\d{3}$/, "CVC должен состоять из 3 цифр")
})

const PaymentContainer = ({ className }) => {
    const { paymentId } = useParams()
    const dispatch = useDispatch()
    const navigate = useNavigate()
    const user = useSelector(selectorUser)

    const [state, setState] = useState({ paymentId: null, payment: null, error: "", isLoading: true })
    const [isPaying, setIsPaying] = useState(false)
    const [payError, setPayError] = useState("")
    const [isRetrying, setIsRetrying] = useState(false)
    const [isRefreshing, setIsRefreshing] = useState(false)

    const {
        register,
        handleSubmit,
        setValue,
        formState: { errors }
    } = useForm({
        defaultValues: { card_number: "", expiry: "", cvc: "" },
        resolver: yupResolver(paymentSchema)
    })

    const logoutAndRedirect = () => {
        localStorage.removeItem("user")
        dispatch(actionUser(null))
        navigate("/login")
    }

    useEffect(() => {
        if (!user) {
            navigate("/login")
            return
        }

        let cancelled = false

        getPayment(paymentId)
            .then((result) => {
                if (cancelled) return
                if (result.status === 401) {
                    localStorage.removeItem("user")
                    dispatch(actionUser(null))
                    navigate("/login")
                    return
                }
                if (result.error) {
                    setState({ paymentId, payment: null, error: result.error, isLoading: false })
                    return
                }
                setState({ paymentId, payment: result.data, error: "", isLoading: false })
            })
            .catch(() => {
                if (!cancelled) {
                    setState({ paymentId, payment: null, error: "Не удалось загрузить платёж", isLoading: false })
                }
            })

        return () => {
            cancelled = true
        }
    }, [user, paymentId, dispatch, navigate])

    const fillTestCard = (number) => {
        setValue("card_number", number, { shouldValidate: true })
        setValue("expiry", TEST_EXPIRY, { shouldValidate: true })
        setValue("cvc", TEST_CVC, { shouldValidate: true })
        setPayError("")
    }

    const onSubmit = async (data) => {
        if (isPaying || !state.payment) return

        setIsPaying(true)
        setPayError("")

        try {
            const result = await payPayment(paymentId, data)

            if (result.status === 401) {
                logoutAndRedirect()
                return
            }

            if (result.error) {
                setPayError(result.error)
                return
            }

            setState((prev) => ({
                ...prev,
                payment: {
                    ...prev.payment,
                    ...result.data,
                    order_payment_status: result.data.status === "succeeded" ? "paid" : prev.payment.order_payment_status
                }
            }))
        } catch {
            setPayError("Не удалось провести платёж. Попробуйте позже")
        } finally {
            setIsPaying(false)
        }
    }

    const handleRetry = async () => {
        if (isRetrying || !state.payment) return

        setIsRetrying(true)
        setPayError("")

        try {
            const result = await createPayment(state.payment.order)

            if (result.status === 401) {
                logoutAndRedirect()
                return
            }

            if (result.error) {
                setPayError(result.error)
                return
            }

            navigate(`/pay/${result.data._id}`, { replace: true })
        } catch {
            setPayError("Не удалось создать новую попытку оплаты. Попробуйте позже")
        } finally {
            setIsRetrying(false)
        }
    }

    const handleRefresh = async () => {
        if (isRefreshing || !state.payment) return

        setIsRefreshing(true)
        setPayError("")

        try {
            const result = await getPayment(paymentId)

            if (result.status === 401) {
                logoutAndRedirect()
                return
            }

            if (result.error) {
                setPayError(result.error)
                return
            }

            setState((prev) => ({ ...prev, payment: result.data }))
        } catch {
            setPayError("Не удалось проверить статус платежа. Попробуйте позже")
        } finally {
            setIsRefreshing(false)
        }
    }

    if (!user || state.paymentId !== paymentId || state.isLoading) {
        return <div className={className}><Loader /></div>
    }

    if (state.error || !state.payment) {
        return (
            <div className={className}>
                <div className="result-card">
                    <div className="result-icon decline" aria-hidden="true">!</div>
                    <h1>Платёж недоступен</h1>
                    <p className="result-note">{state.error || "Платёж не найден"}</p>
                    <div className="pay-actions">
                        <button type="button" className="primary-btn" onClick={() => navigate("/orders")}>Перейти к заказам</button>
                    </div>
                </div>
            </div>
        )
    }

    const payment = state.payment

    if (payment.status === "succeeded") {
        return (
            <div className={className}>
                <div className="result-card">
                    <div className="result-icon" aria-hidden="true">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M5 12.5l4.2 4.2L19 7" />
                        </svg>
                    </div>
                    <h1>Платёж прошёл</h1>
                    <p className="result-amount">{formatPrice(payment.amount)}</p>
                    <p className="result-note">
                        Заказ №{payment.order} оплачен{payment.card_last4 ? ` картой •••• ${payment.card_last4}` : ""}.
                        Статус заказа можно посмотреть в личном кабинете.
                    </p>
                    <div className="pay-actions">
                        <button type="button" className="primary-btn" onClick={() => navigate("/orders")}>Перейти к заказам</button>
                        <button type="button" className="secondary-btn" onClick={() => navigate("/")}>В каталог</button>
                    </div>
                </div>
            </div>
        )
    }

    if (payment.status === "refunded") {
        return (
            <div className={className}>
                <div className="result-card">
                    <div className="result-icon decline" aria-hidden="true">↩</div>
                    <h1>Платёж возвращён</h1>
                    <p className="result-amount">{formatPrice(payment.amount)}</p>
                    <p className="result-note">
                        Заказ №{payment.order} отменён, деньги вернутся на карту{payment.card_last4 ? ` •••• ${payment.card_last4}` : ""}.
                    </p>
                    <div className="pay-actions">
                        <button type="button" className="primary-btn" onClick={() => navigate("/orders")}>Перейти к заказам</button>
                    </div>
                </div>
            </div>
        )
    }

    if (payment.status === "failed" || payment.order_status === "cancelled") {
        const failureText = payment.order_status === "cancelled"
            ? "Заказ отменён — оплата недоступна."
            : payment.failure_reason || "Банк отклонил операцию"

        return (
            <div className={className}>
                <div className="result-card">
                    <div className="result-icon decline" aria-hidden="true">×</div>
                    <h1>Платёж не прошёл</h1>
                    <p className="result-amount">{formatPrice(payment.amount)}</p>
                    <p className="result-error" role="alert">{failureText}</p>
                    {payError && <p className="server-error" role="alert">{payError}</p>}
                    <div className="pay-actions">
                        {payment.order_status !== "cancelled" && (
                            <button type="button" className="primary-btn" onClick={handleRetry} disabled={isRetrying}>
                                {isRetrying ? "Создаём попытку…" : "Попробовать снова"}
                            </button>
                        )}
                        <button type="button" className="secondary-btn" onClick={() => navigate("/orders")}>К заказам</button>
                    </div>
                </div>
            </div>
        )
    }

    // Внешний провайдер (ЮKassa): карту вводит на своей странице, мы показываем переход и статус
    if (payment.provider !== "mock") {
        return (
            <div className={className}>
                <div className="pay-card">
                    <div className="pay-head">
                        <p className="pay-badge">
                            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <rect x="5" y="11" width="14" height="9" rx="2" />
                                <path d="M8 11V8a4 4 0 018 0v3" />
                            </svg>
                            Оплата через ЮKassa
                        </p>
                        <h1>Оплата заказа №{payment.order}</h1>
                        <p className="pay-amount">{formatPrice(payment.amount)}</p>
                    </div>

                    <p className="pay-note">
                        Оплата проходит на защищённой странице ЮKassa. После оплаты вы вернётесь на эту страницу —
                        статус заказа обновится автоматически.
                    </p>

                    {payError && <p className="server-error" role="alert">{payError}</p>}

                    <div className="external-actions">
                        {payment.confirmation_url && (
                            <a className="primary-btn external-link" href={payment.confirmation_url}>
                                Перейти к оплате
                            </a>
                        )}
                        <button type="button" className="secondary-btn" onClick={handleRefresh} disabled={isRefreshing}>
                            {isRefreshing ? "Проверяем статус…" : "Проверить статус"}
                        </button>
                        <button type="button" className="link-btn" onClick={() => navigate("/orders")}>
                            Вернуться к заказам
                        </button>
                    </div>
                </div>
            </div>
        )
    }

    return (
        <div className={className}>
            <div className="pay-card">
                <div className="pay-head">
                    <p className="pay-badge">
                        <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <rect x="5" y="11" width="14" height="9" rx="2" />
                            <path d="M8 11V8a4 4 0 018 0v3" />
                        </svg>
                        Защищённая оплата
                    </p>
                    <h1>Оплата заказа №{payment.order}</h1>
                    <p className="pay-amount">{formatPrice(payment.amount)}</p>
                </div>

                <form className="pay-form" onSubmit={handleSubmit(onSubmit)} noValidate>
                    <div className="field">
                        <label htmlFor="card-number">Номер карты</label>
                        <input
                            id="card-number"
                            type="text"
                            inputMode="numeric"
                            autoComplete="cc-number"
                            placeholder="0000 0000 0000 0000"
                            maxLength={19}
                            {...register("card_number")}
                        />
                        {errors.card_number && <ErrorMessage errorMessage={errors.card_number.message} />}
                    </div>

                    <div className="grid-2">
                        <div className="field">
                            <label htmlFor="card-expiry">Срок действия</label>
                            <input
                                id="card-expiry"
                                type="text"
                                inputMode="numeric"
                                autoComplete="cc-exp"
                                placeholder="ММ/ГГ"
                                maxLength={5}
                                {...register("expiry")}
                            />
                            {errors.expiry && <ErrorMessage errorMessage={errors.expiry.message} />}
                        </div>
                        <div className="field">
                            <label htmlFor="card-cvc">CVC</label>
                            <input
                                id="card-cvc"
                                type="password"
                                inputMode="numeric"
                                autoComplete="cc-csc"
                                placeholder="123"
                                maxLength={3}
                                {...register("cvc")}
                            />
                            {errors.cvc && <ErrorMessage errorMessage={errors.cvc.message} />}
                        </div>
                    </div>

                    {payError && <p className="server-error" role="alert">{payError}</p>}

                    <button type="submit" className="primary-btn pay-submit" disabled={isPaying}>
                        {isPaying ? "Обрабатываем платёж…" : `Оплатить ${formatPrice(payment.amount)}`}
                    </button>
                    <button type="button" className="link-btn" onClick={() => navigate("/orders")}>
                        Вернуться к заказам
                    </button>
                </form>

                <div className="test-panel">
                    <p className="test-title">Тестовый режим</p>
                    <p className="test-note">Это эмулятор платёжного шлюза: данные карты никуда не отправляются. Нажмите на карту, чтобы подставить её в форму.</p>
                    <div className="test-cards">
                        {TEST_CARDS.map(card => (
                            <button
                                key={card.number}
                                type="button"
                                className={`test-card ${card.tone}`}
                                onClick={() => fillTestCard(card.number)}
                            >
                                {card.number}
                                <span>{card.label}</span>
                            </button>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    )
}

export const Payment = styled(PaymentContainer)`
    width: 100%;
    max-width: 560px;
    margin: 0 auto;
    padding: 28px 24px 64px;
    min-height: 60vh;
    display: flex;
    flex-direction: column;
    gap: 18px;

    .pay-card,
    .result-card {
        display: flex;
        flex-direction: column;
        gap: 16px;
        padding: 26px;
        background-color: var(--surface);
        border: 1px solid var(--border);
        border-radius: 24px;
        box-shadow: var(--shadow-card);
    }

    .result-card {
        align-items: center;
        text-align: center;
        gap: 12px;
        padding: 32px 26px;
    }

    .pay-head {
        display: flex;
        flex-direction: column;
        gap: 8px;
    }

    .pay-badge {
        align-self: flex-start;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 4px 10px;
        border-radius: 999px;
        background-color: var(--accent-tint);
        color: var(--accent);
        font-size: 12px;
        font-weight: 700;
    }

    h1 {
        font-size: 24px;
        font-weight: 800;
        letter-spacing: -0.015em;
        line-height: 1.2;
    }

    .pay-amount {
        font-size: 34px;
        font-weight: 800;
        letter-spacing: -0.02em;
        line-height: 1.1;
        font-variant-numeric: tabular-nums;
    }

    .result-amount {
        font-size: 30px;
        font-weight: 800;
        letter-spacing: -0.02em;
        line-height: 1.1;
        font-variant-numeric: tabular-nums;
    }

    .result-note {
        max-width: 380px;
        color: var(--muted);
        font-size: 14px;
        line-height: 1.55;
    }

    .pay-note {
        color: var(--muted);
        font-size: 14px;
        line-height: 1.55;
    }

    .external-actions {
        display: flex;
        flex-direction: column;
        gap: 10px;
    }

    .external-link {
        display: flex;
        align-items: center;
        justify-content: center;
        text-decoration: none;
    }

    .pay-form {
        display: flex;
        flex-direction: column;
        gap: 14px;
    }

    .field {
        display: flex;
        flex-direction: column;
        gap: 6px;
        min-width: 0;
    }

    .field label {
        font-size: 13px;
        font-weight: 600;
    }

    .field input {
        width: 100%;
        height: 46px;
        padding: 0 12px;
        border: 1px solid var(--border-strong);
        border-radius: var(--radius-sm);
        background-color: #fff;
        color: var(--ink);
        font-size: 15px;
        letter-spacing: 0.02em;
        transition: border-color 0.15s ease, box-shadow 0.15s ease;
    }

    .field input::placeholder {
        color: var(--muted);
        opacity: 0.7;
        letter-spacing: normal;
    }

    .field input:focus {
        outline: 0;
        border-color: var(--accent);
        box-shadow: 0 0 0 3px rgba(14, 92, 68, 0.14);
    }

    .grid-2 {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 12px;
    }

    .server-error {
        padding: 10px 12px;
        border-radius: var(--radius-sm);
        background-color: var(--danger-tint);
        color: var(--danger);
        font-size: 14px;
        line-height: 1.4;
    }

    .result-error {
        padding: 10px 12px;
        border-radius: var(--radius-sm);
        background-color: var(--danger-tint);
        color: var(--danger);
        font-size: 14px;
        line-height: 1.45;
        max-width: 100%;
    }

    .primary-btn,
    .secondary-btn {
        height: 48px;
        padding: 0 20px;
        border-radius: 12px;
        font-size: 15px;
        font-weight: 600;
        cursor: pointer;
        transition: background-color 0.15s ease;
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
        background-color: var(--surface);
        border: 1px solid var(--border-strong);
        color: var(--ink);
    }

    .secondary-btn:hover {
        background-color: var(--surface-muted);
    }

    .pay-submit {
        width: 100%;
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

    .result-icon {
        width: 64px;
        height: 64px;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 50%;
        background-color: var(--accent-tint);
        color: var(--accent);
        font-size: 30px;
        font-weight: 700;
        line-height: 1;
    }

    .result-icon svg {
        width: 32px;
        height: 32px;
    }

    .result-icon.decline {
        background-color: var(--danger-tint);
        color: var(--danger);
    }

    .pay-actions {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 10px;
        margin-top: 4px;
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

    .test-cards {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
    }

    .test-card {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 2px;
        padding: 8px 12px;
        border: 1px solid #e0b93a;
        border-radius: 10px;
        background-color: #fff;
        color: var(--ink);
        font-size: 13px;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        cursor: pointer;
        transition: border-color 0.15s ease, background-color 0.15s ease;
    }

    .test-card span {
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.04em;
        text-transform: uppercase;
        color: #1e6b3a;
    }

    .test-card.decline span {
        color: var(--danger);
    }

    .test-card:hover {
        border-color: var(--ink);
        background-color: #fffdf5;
    }

    @media (max-width: 640px) {
        padding: 20px 16px 48px;

        .pay-card {
            padding: 20px;
        }

        .result-card {
            padding: 24px 18px;
        }

        h1 {
            font-size: 22px;
        }

        .pay-amount {
            font-size: 28px;
        }
    }
`
