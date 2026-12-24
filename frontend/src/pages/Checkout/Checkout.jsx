import styled from "styled-components"
import { useEffect, useState } from "react"
import { Controller, useForm, useWatch } from "react-hook-form"
import { yupResolver } from "@hookform/resolvers/yup"
import * as yup from "yup"
import { useDispatch, useSelector } from "react-redux"
import { useNavigate } from "react-router"
import { getBasket, getPublicPromoCodes, postOrder, postValidatePromo } from "../../api"
import { Loader, ErrorMessage, AutocompleteInput, FormAutocomplete } from "../../components"
import PinSVG from "../../assets/svg/pin.svg?react"
import UserSVG from "../../assets/svg/user.svg?react"
import HomeSVG from "../../assets/svg/home.svg?react"
import DiscountSVG from "../../assets/svg/discount.svg?react"
import { actionBasket, actionGlobalError, actionUser, actionToast } from "../../actions"
import { selectorBasket, selectorUser } from "../../selectors"
import { useFetchData } from "../../hooks"
import {
    COURIER_COST,
    FREE_DELIVERY_FROM,
    PICKUP_ADDRESS,
    DELIVERY_LABELS,
    PAYMENT_LABELS,
    getDeliveryCost,
    discountCalculation,
    formatPrice,
    selectPriceToBasket,
    getDiscount,
    CITY_SUGGESTIONS,
    NAME_SUGGESTIONS,
    STREET_SUGGESTIONS,
    formatPhoneInput
} from "../../utils"

const checkoutSchema = yup.object().shape({
    customer_name: yup
        .string()
        .trim()
        .required("Укажите имя получателя")
        .matches(/^[a-zA-Zа-яА-ЯёЁ\s-]+$/, "Имя может содержать буквы, пробел и дефис")
        .min(2, "Слишком короткое имя")
        .max(100, "Слишком длинное имя"),
    phone: yup
        .string()
        .trim()
        .required("Укажите телефон")
        .test("phone", "Укажите корректный телефон, например +7 900 123-45-67", (value) => {
            const digits = (value || "").replace(/\D/g, "")
            return (digits.length === 11 && (digits[0] === "7" || digits[0] === "8")) || digits.length === 10
        }),
    delivery_method: yup
        .string()
        .oneOf(["pickup", "courier"], "Выберите способ доставки")
        .required("Выберите способ доставки"),
    city: yup
        .string()
        .trim()
        .when("delivery_method", {
            is: "courier",
            then: (schema) => schema.required("Укажите город").max(100, "Слишком длинный город"),
            otherwise: (schema) => schema.optional()
        }),
    address: yup
        .string()
        .trim()
        .when("delivery_method", {
            is: "courier",
            then: (schema) => schema.required("Укажите улицу, дом и квартиру").max(300, "Слишком длинный адрес"),
            otherwise: (schema) => schema.optional()
        }),
    payment_method: yup
        .string()
        .oneOf(["online", "card", "cash"], "Выберите способ оплаты")
        .required("Выберите способ оплаты"),
    comment: yup
        .string()
        .max(500, "Комментарий не длиннее 500 символов")
        .optional()
})

const CheckoutContainer = ({ className }) => {
    const dispatch = useDispatch()
    const navigate = useNavigate()
    const user = useSelector(selectorUser)
    const basket = useSelector(selectorBasket)
    const { fetchData, isLoading } = useFetchData()

    const [placedOrder, setPlacedOrder] = useState(null)
    const [serverError, setServerError] = useState("")
    const [isSubmitting, setIsSubmitting] = useState(false)
    const [promoInput, setPromoInput] = useState("")
    const [appliedPromo, setAppliedPromo] = useState(null)
    const [promoError, setPromoError] = useState("")
    const [isApplyingPromo, setIsApplyingPromo] = useState(false)
    const [publicPromos, setPublicPromos] = useState([])

    const {
        register,
        handleSubmit,
        control,
        formState: { errors }
    } = useForm({
        defaultValues: {
            customer_name: user?.name || "",
            phone: "",
            delivery_method: "pickup",
            city: "",
            address: "",
            payment_method: "online",
            comment: ""
        },
        resolver: yupResolver(checkoutSchema)
    })

    useEffect(() => {
        if (user) {
            if (!Object.keys(basket).length) {
                fetchData(getBasket, actionGlobalError, actionBasket, [user._id])
            }
        } else {
            navigate("/login")
        }
    }, [user, basket, fetchData, navigate])

    // Действующие промокоды для подсказок в поле «Промокод» (ошибки загрузки не мешают оформлению)
    useEffect(() => {
        let cancelled = false
        getPublicPromoCodes()
            .then((result) => {
                if (cancelled) return
                if (!result?.error && Array.isArray(result?.data)) setPublicPromos(result.data)
            })
            .catch(() => {})
        return () => {
            cancelled = true
        }
    }, [])

    const deliveryMethod = useWatch({ control, name: "delivery_method" })
    const paymentMethod = useWatch({ control, name: "payment_method" })

    const products = basket.products || []
    const { priceResult, priceDiscountResult } = selectPriceToBasket(products)
    const discount = getDiscount(priceResult, priceDiscountResult)
    const totalItems = products.reduce((sum, item) => sum + item.selected_count, 0)
    const savings = priceResult - priceDiscountResult
    const promoDiscount = appliedPromo ? Math.floor((priceDiscountResult * appliedPromo.discount_percent) / 100) : 0
    const deliveryCost = getDeliveryCost(deliveryMethod, priceDiscountResult)
    const total = priceDiscountResult - promoDiscount + deliveryCost
    const promoSuggestions = publicPromos.map((promo) => ({
        value: promo.code,
        label: promo.code,
        hint: `−${promo.discount_percent}%${promo.min_order_total > 0 ? ` · от ${formatPrice(promo.min_order_total)}` : ""}`
    }))

    const handleApplyPromo = async () => {
        if (isApplyingPromo) return

        const code = promoInput.trim()
        if (!code) {
            setPromoError("Введите промокод")
            return
        }

        setIsApplyingPromo(true)
        setPromoError("")

        try {
            const result = await postValidatePromo({ code, items_total: priceDiscountResult })

            if (result.status === 401) {
                localStorage.removeItem("user")
                dispatch(actionUser(null))
                navigate("/login")
                return
            }

            if (result.error) {
                setPromoError(result.error)
                return
            }

            setAppliedPromo(result.data)
            setPromoInput("")
            dispatch(actionToast({ message: `Промокод ${result.data.code} применён`, type: "success" }))
        } catch {
            setPromoError("Не удалось проверить промокод. Попробуйте позже")
        } finally {
            setIsApplyingPromo(false)
        }
    }

    const handleRemovePromo = () => {
        setAppliedPromo(null)
        setPromoError("")
    }

    const onSubmit = async (data) => {
        if (!products.length || isSubmitting) return

        setIsSubmitting(true)
        setServerError("")

        try {
            const result = await postOrder({
                ...data,
                promo_code: appliedPromo ? appliedPromo.code : ""
            })

            if (result.status === 401) {
                localStorage.removeItem("user")
                dispatch(actionUser(null))
                navigate("/login")
                return
            }

            if (result.error) {
                setServerError(result.error)
                // Промокод могли успеть исчерпать или отключить — снимаем скидку, чтобы пересчитать итог
                if (appliedPromo && /промокод/i.test(result.error)) {
                    setAppliedPromo(null)
                }
                return
            }

            setPlacedOrder(result.data)
            dispatch(actionBasket({ ...basket, products: [] }))
            dispatch(actionToast({ message: `Заказ №${result.data._id} оформлен`, type: "success" }))

            // Онлайн-оплата: переходим на страницу эмулятора платёжного шлюза
            if (result.data.payment_method === "online" && result.data.payment) {
                navigate(`/pay/${result.data.payment._id}`)
            }
        } catch {
            setServerError("Не удалось оформить заказ. Попробуйте позже")
        } finally {
            setIsSubmitting(false)
        }
    }

    if (!user || isLoading || !Object.keys(basket).length) {
        return <div className={className}><Loader /></div>
    }

    if (placedOrder) {
        return (
            <div className={className}>
                <div className="success-card">
                    <div className="success-icon" aria-hidden="true">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M5 12.5l4.2 4.2L19 7" />
                        </svg>
                    </div>
                    <h1>Заказ оформлен</h1>
                    <p className="success-text">
                        Заказ №{placedOrder._id} принят. Мы свяжемся с вами по телефону {placedOrder.phone}, чтобы подтвердить детали.
                    </p>
                    <dl className="success-details">
                        {placedOrder.promo_discount > 0 && (
                            <div>
                                <dt>Промокод {placedOrder.promo_code}</dt>
                                <dd>−{formatPrice(placedOrder.promo_discount)}</dd>
                            </div>
                        )}
                        <div>
                            <dt>Сумма к оплате</dt>
                            <dd>{formatPrice(placedOrder.total)}</dd>
                        </div>
                        <div>
                            <dt>Доставка</dt>
                            <dd>
                                {placedOrder.delivery_method === "courier"
                                    ? `${DELIVERY_LABELS.courier}: ${placedOrder.city}, ${placedOrder.address}`
                                    : `${DELIVERY_LABELS.pickup}: ${PICKUP_ADDRESS}`}
                            </dd>
                        </div>
                        <div>
                            <dt>Оплата</dt>
                            <dd>{PAYMENT_LABELS[placedOrder.payment_method]}</dd>
                        </div>
                    </dl>
                    <div className="success-actions">
                        <button type="button" className="primary-btn" onClick={() => navigate("/orders")}>Перейти к заказам</button>
                        <button type="button" className="secondary-btn" onClick={() => navigate("/")}>Вернуться в каталог</button>
                    </div>
                </div>
            </div>
        )
    }

    if (products.length === 0) {
        return (
            <div className={className}>
                <div className="empty-card">
                    <h1>Корзина пуста</h1>
                    <p>Добавьте товары в корзину, чтобы оформить заказ.</p>
                    <button type="button" className="primary-btn" onClick={() => navigate("/")}>Перейти в каталог</button>
                </div>
            </div>
        )
    }

    return (
        <div className={className}>
            <div className="checkout-head">
                <button type="button" className="back-link" onClick={() => navigate("/basket")}>Вернуться в корзину</button>
                <h1>Оформление заказа</h1>
            </div>

            <form className="layout" onSubmit={handleSubmit(onSubmit)} noValidate>
                <div className="form-card">
                    <section className="form-section">
                        <h2>Получатель</h2>
                        <div className="grid-2">
                            <div className="field">
                                <label htmlFor="customer_name">Имя и фамилия</label>
                                <FormAutocomplete
                                    control={control}
                                    name="customer_name"
                                    id="customer_name"
                                    type="text"
                                    autoComplete="name"
                                    suggestions={NAME_SUGGESTIONS}
                                    listboxLabel="Имена"
                                    icon={<UserSVG />}
                                />
                                {errors.customer_name && <ErrorMessage errorMessage={errors.customer_name.message} />}
                            </div>
                            <div className="field">
                                <label htmlFor="phone">Телефон</label>
                                <Controller
                                    control={control}
                                    name="phone"
                                    render={({ field }) => (
                                        <input
                                            {...field}
                                            id="phone"
                                            type="tel"
                                            inputMode="tel"
                                            autoComplete="tel"
                                            placeholder="+7 900 123-45-67"
                                            value={field.value || ""}
                                            onChange={(event) => field.onChange(formatPhoneInput(event.target.value))}
                                        />
                                    )}
                                />
                                {errors.phone && <ErrorMessage errorMessage={errors.phone.message} />}
                            </div>
                        </div>
                    </section>

                    <section className="form-section">
                        <h2>Доставка</h2>
                        <div className="options">
                            <label className={deliveryMethod === "pickup" ? "option selected" : "option"}>
                                <input type="radio" value="pickup" {...register("delivery_method")} />
                                <span>
                                    <span className="option-title">Самовывоз</span>
                                    <span className="option-note">Бесплатно, {PICKUP_ADDRESS}</span>
                                </span>
                            </label>
                            <label className={deliveryMethod === "courier" ? "option selected" : "option"}>
                                <input type="radio" value="courier" {...register("delivery_method")} />
                                <span>
                                    <span className="option-title">Курьер</span>
                                    <span className="option-note">{formatPrice(COURIER_COST)}, бесплатно от {formatPrice(FREE_DELIVERY_FROM)}</span>
                                </span>
                            </label>
                        </div>

                        {deliveryMethod === "courier" && (
                            <div className="grid-2">
                                <div className="field">
                                    <label htmlFor="city">Город</label>
                                    <FormAutocomplete
                                        control={control}
                                        name="city"
                                        id="city"
                                        placeholder="Начните вводить название"
                                        suggestions={CITY_SUGGESTIONS}
                                        listboxLabel="Города"
                                        emptyMessage="Такого города нет в списке — можно ввести свой"
                                        icon={<PinSVG />}
                                    />
                                    {errors.city && <ErrorMessage errorMessage={errors.city.message} />}
                                </div>
                                <div className="field">
                                    <label htmlFor="address">Улица, дом, квартира</label>
                                    <FormAutocomplete
                                        control={control}
                                        name="address"
                                        id="address"
                                        type="text"
                                        autoComplete="street-address"
                                        suggestions={STREET_SUGGESTIONS}
                                        listboxLabel="Улицы"
                                        icon={<HomeSVG />}
                                    />
                                    {errors.address && <ErrorMessage errorMessage={errors.address.message} />}
                                </div>
                            </div>
                        )}
                    </section>

                    <section className="form-section">
                        <h2>Оплата</h2>
                        <div className="options">
                            <label className={paymentMethod === "online" ? "option option-online selected" : "option option-online"}>
                                <input type="radio" value="online" {...register("payment_method")} />
                                <span>
                                    <span className="option-title">Онлайн-оплата картой</span>
                                    <span className="option-note">После подтверждения заказа вы перейдёте на защищённую страницу оплаты</span>
                                </span>
                            </label>
                            <label className={paymentMethod === "card" ? "option selected" : "option"}>
                                <input type="radio" value="card" {...register("payment_method")} />
                                <span>
                                    <span className="option-title">Картой при получении</span>
                                    <span className="option-note">Терминал у курьера или на пункте выдачи</span>
                                </span>
                            </label>
                            <label className={paymentMethod === "cash" ? "option selected" : "option"}>
                                <input type="radio" value="cash" {...register("payment_method")} />
                                <span>
                                    <span className="option-title">Наличными при получении</span>
                                    <span className="option-note">Подготовьте точную сумму</span>
                                </span>
                            </label>
                        </div>
                    </section>

                    <section className="form-section">
                        <h2>Комментарий</h2>
                        <div className="field">
                            <label htmlFor="comment">Пожелания к заказу</label>
                            <textarea id="comment" rows={3} placeholder="Например: позвонить за час до доставки" {...register("comment")} />
                            {errors.comment && <ErrorMessage errorMessage={errors.comment.message} />}
                        </div>
                    </section>
                </div>

                <aside className="summary-card">
                    <h2>Ваш заказ</h2>

                    <ul className="summary-items">
                        {products.map(item => (
                            <li key={item._id}>
                                <span className="item-name">
                                    {item.product.title}
                                    <span className="item-qty"> × {item.selected_count}</span>
                                </span>
                                <span className="item-sum">
                                    {formatPrice(discountCalculation(item.product.price, item.product.discount) * item.selected_count)}
                                </span>
                            </li>
                        ))}
                    </ul>

                    <div className="summary-totals">
                        <div className="row">
                            <span>Товары ({totalItems})</span>
                            <span>{formatPrice(priceResult)}</span>
                        </div>
                        <div className="row discount-row">
                            <span>Скидка{products.length ? ` ${discount}%` : ""}</span>
                            <span>{savings > 0 ? `−${formatPrice(savings)}` : formatPrice(0)}</span>
                        </div>
                        {appliedPromo && (
                            <div className="row promo-row">
                                <span>Промокод {appliedPromo.code} (−{appliedPromo.discount_percent}%)</span>
                                <span>−{formatPrice(promoDiscount)}</span>
                            </div>
                        )}
                        <div className="row">
                            <span>Доставка</span>
                            <span>{deliveryCost > 0 ? formatPrice(deliveryCost) : "бесплатно"}</span>
                        </div>
                        <div className="total-row">
                            <span>К оплате</span>
                            <span>{formatPrice(total)}</span>
                        </div>
                    </div>

                    <div className="promo-block">
                        {appliedPromo ? (
                            <div className="promo-applied">
                                <span>Промокод {appliedPromo.code} применён</span>
                                <button type="button" className="promo-remove" onClick={handleRemovePromo}>Убрать</button>
                            </div>
                        ) : (
                            <>
                                <div className="promo-form">
                                    <AutocompleteInput
                                        id="promo-code"
                                        type="text"
                                        className="promo-autocomplete"
                                        inputClassName="promo-input"
                                        placeholder="Промокод"
                                        aria-label="Промокод"
                                        autoComplete="off"
                                        maxLength={30}
                                        value={promoInput}
                                        onChange={(event) => setPromoInput(event.target.value)}
                                        suggestions={promoSuggestions}
                                        listboxLabel="Доступные промокоды"
                                        icon={<DiscountSVG />}
                                        onKeyDown={(event) => {
                                            // При открытом списке Enter выбирает подсказку, а применяет промокод только без списка
                                            if (event.key === "Enter" && event.currentTarget.getAttribute("aria-expanded") !== "true") {
                                                event.preventDefault()
                                                handleApplyPromo()
                                            }
                                        }}
                                    />
                                    <button
                                        type="button"
                                        className="promo-apply-btn"
                                        onClick={handleApplyPromo}
                                        disabled={isApplyingPromo}
                                    >
                                        {isApplyingPromo ? "Проверяем…" : "Применить"}
                                    </button>
                                </div>
                                {promoError && <p className="promo-error" role="alert">{promoError}</p>}
                            </>
                        )}
                    </div>

                    {serverError && <p className="server-error" role="alert">{serverError}</p>}

                    <button type="submit" className="primary-btn submit-btn" disabled={isSubmitting}>
                        {isSubmitting ? "Оформляем…" : "Подтвердить заказ"}
                    </button>

                    {serverError && (
                        <button type="button" className="link-btn" onClick={() => navigate("/basket")}>
                            Вернуться в корзину
                        </button>
                    )}
                </aside>
            </form>
        </div>
    )
}

export const Checkout = styled(CheckoutContainer)`
    width: 100%;
    max-width: var(--container);
    margin: 0 auto;
    padding: 28px 24px 64px;
    position: relative;
    min-height: 60vh;
    display: flex;
    flex-direction: column;
    gap: 18px;

    .checkout-head {
        display: flex;
        flex-direction: column;
        gap: 8px;
    }

    .back-link {
        align-self: flex-start;
        font-size: 14px;
        color: var(--muted);
        cursor: pointer;
        transition: color 0.15s ease;
    }

    .back-link:hover {
        color: var(--accent);
    }

    h1 {
        font-size: 34px;
        font-weight: 800;
        letter-spacing: -0.02em;
        line-height: 1.1;
    }

    .layout {
        display: grid;
        grid-template-columns: minmax(0, 1fr) 340px;
        gap: 24px;
        align-items: start;
    }

    .form-card {
        display: flex;
        flex-direction: column;
        gap: 22px;
        padding: 24px;
        background-color: var(--surface);
        border: 1px solid var(--border);
        border-radius: var(--radius-lg);
    }

    .form-section {
        display: flex;
        flex-direction: column;
        gap: 12px;
    }

    .form-section h2,
    .summary-card h2 {
        font-size: 16px;
        font-weight: 700;
        letter-spacing: -0.005em;
    }

    .grid-2 {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 12px;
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

    input[type="text"],
    input[type="tel"],
    textarea {
        width: 100%;
        padding: 0 12px;
        border: 1px solid var(--border-strong);
        border-radius: var(--radius-sm);
        background-color: #fff;
        font-size: 15px;
        color: var(--ink);
        transition: border-color 0.15s ease, box-shadow 0.15s ease;
    }

    input[type="text"],
    input[type="tel"] {
        height: 44px;
    }

    textarea {
        padding: 10px 12px;
        line-height: 1.5;
        resize: vertical;
        min-height: 84px;
    }

    input::placeholder,
    textarea::placeholder {
        color: var(--muted);
        opacity: 0.75;
    }

    input:focus,
    textarea:focus {
        outline: 0;
        border-color: var(--accent);
        box-shadow: 0 0 0 3px rgba(14, 92, 68, 0.14);
    }

    .options {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 10px;
    }

    .option {
        display: flex;
        align-items: flex-start;
        gap: 10px;
        padding: 12px 14px;
        border: 1px solid var(--border-strong);
        border-radius: var(--radius-md);
        cursor: pointer;
        transition: border-color 0.15s ease, background-color 0.15s ease;
    }

    .option:hover {
        border-color: var(--ink);
    }

    .option.selected {
        border-color: var(--accent);
        background-color: #f3f9f6;
    }

    .option-online {
        grid-column: 1 / -1;
    }

    .option input[type="radio"] {
        width: 18px;
        height: 18px;
        margin-top: 2px;
        flex-shrink: 0;
        accent-color: var(--accent);
        cursor: pointer;
    }

    .option > span {
        display: flex;
        flex-direction: column;
        gap: 2px;
        min-width: 0;
    }

    .option-title {
        font-size: 14px;
        font-weight: 600;
        line-height: 1.35;
    }

    .option-note {
        font-size: 12px;
        line-height: 1.4;
        color: var(--muted);
    }

    .summary-card {
        position: sticky;
        top: 88px;
        display: flex;
        flex-direction: column;
        gap: 14px;
        padding: 20px;
        background-color: var(--surface);
        border: 1px solid var(--border);
        border-radius: var(--radius-lg);
    }

    .summary-items {
        list-style: none;
        display: flex;
        flex-direction: column;
        gap: 8px;
        max-height: 220px;
        overflow-y: auto;
        padding-right: 4px;
    }

    .summary-items li {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        gap: 12px;
        font-size: 14px;
        line-height: 1.4;
    }

    .item-qty {
        color: var(--muted);
        white-space: nowrap;
    }

    .item-sum {
        flex-shrink: 0;
        font-weight: 500;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
    }

    .summary-totals {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding-top: 12px;
        border-top: 1px solid var(--border);
    }

    .row {
        display: flex;
        justify-content: space-between;
        gap: 12px;
        font-size: 14px;
        color: var(--muted);
        font-variant-numeric: tabular-nums;
    }

    .discount-row span:last-child,
    .promo-row span:last-child {
        color: var(--accent);
        font-weight: 500;
    }

    .promo-block {
        display: flex;
        flex-direction: column;
        gap: 8px;
    }

    .promo-form {
        display: flex;
        gap: 8px;
    }

    .promo-autocomplete {
        flex: 1;
        min-width: 0;
    }

    .promo-autocomplete .autocomplete-list {
        min-width: 240px;
    }

    .promo-input {
        min-width: 0;
        text-transform: uppercase;
    }

    .promo-input::placeholder {
        text-transform: none;
    }

    .promo-apply-btn {
        height: 44px;
        padding: 0 14px;
        flex-shrink: 0;
        border: 1px solid var(--border-strong);
        border-radius: var(--radius-sm);
        background-color: var(--surface);
        color: var(--ink);
        font-size: 14px;
        font-weight: 600;
        cursor: pointer;
        transition: border-color 0.15s ease, background-color 0.15s ease;
    }

    .promo-apply-btn:hover:not(:disabled) {
        border-color: var(--ink);
        background-color: var(--surface-muted);
    }

    .promo-apply-btn:disabled {
        opacity: 0.55;
        cursor: default;
    }

    .promo-applied {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 10px 12px;
        border-radius: var(--radius-sm);
        background-color: var(--accent-tint);
        color: var(--accent);
        font-size: 14px;
        font-weight: 600;
    }

    .promo-remove {
        flex-shrink: 0;
        font-size: 13px;
        font-weight: 600;
        color: var(--accent);
        text-decoration: underline;
        cursor: pointer;
    }

    .promo-error {
        color: var(--danger);
        font-size: 13px;
        line-height: 1.4;
    }

    .total-row {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        gap: 12px;
        margin-top: 4px;
        padding-top: 10px;
        border-top: 1px solid var(--border);
        font-size: 17px;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
    }

    .server-error {
        padding: 10px 12px;
        border-radius: var(--radius-sm);
        background-color: var(--danger-tint);
        color: var(--danger);
        font-size: 14px;
        line-height: 1.4;
    }

    .primary-btn,
    .secondary-btn {
        height: 46px;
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
        opacity: 0.5;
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

    .submit-btn {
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

    .success-card,
    .empty-card {
        width: 100%;
        max-width: 560px;
        margin: 24px auto 0;
        padding: 36px;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 14px;
        text-align: center;
        background-color: var(--surface);
        border: 1px solid var(--border);
        border-radius: 24px;
        box-shadow: var(--shadow-card);
    }

    .empty-card {
        box-shadow: none;
    }

    .success-icon {
        width: 64px;
        height: 64px;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 50%;
        background-color: var(--accent-tint);
        color: var(--accent);
    }

    .success-icon svg {
        width: 32px;
        height: 32px;
    }

    .success-card h1,
    .empty-card h1 {
        font-size: 28px;
        font-weight: 800;
        letter-spacing: -0.015em;
    }

    .success-text,
    .empty-card p {
        max-width: 420px;
        color: var(--muted);
        line-height: 1.55;
    }

    .success-details {
        width: 100%;
        display: flex;
        flex-direction: column;
        gap: 8px;
        margin-top: 4px;
        padding: 14px 0;
        border-top: 1px solid var(--border);
        border-bottom: 1px solid var(--border);
    }

    .success-details div {
        display: flex;
        justify-content: space-between;
        gap: 16px;
        font-size: 14px;
        text-align: left;
    }

    .success-details dt {
        flex-shrink: 0;
        color: var(--muted);
    }

    .success-details dd {
        font-weight: 500;
        text-align: right;
    }

    .success-actions {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 10px;
        margin-top: 4px;
    }

    @media (max-width: 960px) {
        .layout {
            grid-template-columns: 1fr;
        }

        .summary-card {
            position: static;
        }
    }

    @media (max-width: 640px) {
        padding: 20px 16px 48px;

        h1 {
            font-size: 28px;
        }

        .form-card {
            padding: 16px;
        }

        .grid-2,
        .options {
            grid-template-columns: 1fr;
        }

        .success-card,
        .empty-card {
            padding: 24px 16px;
        }
    }
`
