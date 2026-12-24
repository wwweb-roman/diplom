import styled from "styled-components"
import { useRef, useState } from "react"
import { useForm } from "react-hook-form"
import { yupResolver } from "@hookform/resolvers/yup"
import * as yup from "yup"
import { useDispatch, useSelector } from "react-redux"
import { Button } from "../Button/Button"
import { ErrorMessage } from "../ErrorMessage/ErrorMessage"
import { FormAutocomplete } from "../AutocompleteInput/AutocompleteInput"
import { Loader } from "../Loader/Loader"
import DiscountSVG from "../../assets/svg/discount.svg?react"
import { useModalFocusTrap } from "../../hooks"
import { deleteAdminData, postAdminData, putAdminData } from "../../api"
import { actionAdminData } from "../../actions"
import { selectorAdminData } from "../../selectors"
import { formatPrice, PROMO_CODE_SUGGESTIONS } from "../../utils"

const promoSchema = yup.object().shape({
    code: yup
        .string()
        .transform((value) => (typeof value === "string" ? value.trim().toUpperCase() : value))
        .required("Укажите код промокода")
        .matches(/^[A-Z0-9_-]{3,30}$/, "Код: от 3 до 30 символов — латинские буквы, цифры, дефис или подчёркивание"),
    discount_percent: yup
        .string()
        .trim()
        .required("Укажите скидку от 1 до 100")
        .matches(/^\d+$/, "Скидка должна быть целым числом от 1 до 100")
        .test("range", "Скидка должна быть от 1 до 100", (value) => Number(value) >= 1 && Number(value) <= 100),
    min_order_total: yup
        .string()
        .trim()
        .transform((value) => (value === "" || value === undefined || value === null ? "0" : value))
        .matches(/^\d+$/, "Минимальная сумма должна быть целым числом от 0"),
    max_uses: yup
        .string()
        .trim()
        .test(
            "uses",
            "Лимит использований — целое число от 1 или оставьте поле пустым",
            (value) => !value || (/^\d+$/.test(value) && Number(value) >= 1)
        ),
    expires_at: yup
        .string()
        .trim()
        .test("date", "Укажите дату в формате ГГГГ-ММ-ДД", (value) => !value || /^\d{4}-\d{2}-\d{2}$/.test(value)),
    is_active: yup.boolean()
})

const toFormValues = (promo) => promo
    ? {
        code: promo.code,
        discount_percent: String(promo.discount_percent),
        min_order_total: String(promo.min_order_total),
        max_uses: promo.max_uses === null || promo.max_uses === undefined ? "" : String(promo.max_uses),
        expires_at: promo.expires_at || "",
        is_active: Boolean(promo.is_active)
    }
    : {
        code: "",
        discount_percent: "10",
        min_order_total: "0",
        max_uses: "",
        expires_at: "",
        is_active: true
    }

// "2026-12-31" -> "31.12.2026" без пересчёта часовых поясов
const formatDateOnly = (value) => {
    const [year, month, day] = value.split("-")
    return `${day}.${month}.${year}`
}

const getTodayIso = () => {
    const now = new Date()
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`
}

const getPromoState = (promo, today) => {
    if (!promo.is_active) return { label: "Выключен", tone: "off" }
    if (promo.expires_at && promo.expires_at < today) return { label: "Истёк", tone: "off" }
    if (promo.max_uses !== null && promo.used_count >= promo.max_uses) return { label: "Исчерпан", tone: "used" }
    return { label: "Активен", tone: "active" }
}

const PromoModal = ({ promo, onClose, onSaved }) => {
    const isEdit = Boolean(promo)
    const [loading, setLoading] = useState(false)
    const [serverError, setServerError] = useState("")
    const modalRef = useRef(null)

    const handleClose = () => {
        if (loading) return
        onClose()
    }

    // Доступность модалки: Escape закрывает (если не идёт сохранение), Tab ходит по кругу
    useModalFocusTrap(modalRef, handleClose, true)

    const {
        register,
        handleSubmit,
        control,
        formState: { errors }
    } = useForm({
        defaultValues: toFormValues(promo),
        resolver: yupResolver(promoSchema)
    })

    const onSubmit = async (data) => {
        if (loading) return

        setLoading(true)
        setServerError("")

        const payload = {
            code: data.code.trim().toUpperCase(),
            discount_percent: Number(data.discount_percent),
            min_order_total: data.min_order_total === "" ? 0 : Number(data.min_order_total),
            max_uses: data.max_uses === "" ? null : Number(data.max_uses),
            expires_at: data.expires_at || null,
            is_active: Boolean(data.is_active)
        }

        try {
            const loaded = isEdit
                ? await putAdminData("promo-codes", { ...payload, _id: promo._id })
                : await postAdminData("promo-codes", payload)

            if (loaded.error) {
                setServerError(loaded.error)
                return
            }

            onSaved(loaded.data)
        } catch {
            setServerError("Не удалось сохранить промокод. Попробуйте позже")
        } finally {
            setLoading(false)
        }
    }

    return (
        <div className="promo-modal" role="dialog" aria-modal="true" aria-label={isEdit ? "Редактирование промокода" : "Новый промокод"} ref={modalRef}>
            <form className="modal-card" onSubmit={handleSubmit(onSubmit)} noValidate>
                <div className="modal-head">
                    <h3>{isEdit ? `Промокод ${promo.code}` : "Новый промокод"}</h3>
                </div>

                <div className="modal-grid">
                    <div className="field">
                        <label htmlFor="promo-field-code">Код</label>
                        <FormAutocomplete
                            control={control}
                            name="code"
                            id="promo-field-code"
                            type="text"
                            autoComplete="off"
                            maxLength={30}
                            placeholder="Например, SALE10"
                            suggestions={PROMO_CODE_SUGGESTIONS}
                            listboxLabel="Шаблоны промокодов"
                            icon={<DiscountSVG />}
                        />
                        {errors.code && <ErrorMessage errorMessage={errors.code.message} />}
                    </div>
                    <div className="field">
                        <label htmlFor="promo-field-discount">Скидка, %</label>
                        <input id="promo-field-discount" type="text" inputMode="numeric" autoComplete="off" {...register("discount_percent")} />
                        {errors.discount_percent && <ErrorMessage errorMessage={errors.discount_percent.message} />}
                    </div>
                    <div className="field">
                        <label htmlFor="promo-field-min">Мин. сумма товаров, ₽</label>
                        <input id="promo-field-min" type="text" inputMode="numeric" autoComplete="off" {...register("min_order_total")} />
                        {errors.min_order_total && <ErrorMessage errorMessage={errors.min_order_total.message} />}
                    </div>
                    <div className="field">
                        <label htmlFor="promo-field-uses">Лимит использований</label>
                        <input id="promo-field-uses" type="text" inputMode="numeric" autoComplete="off" placeholder="Без ограничения" {...register("max_uses")} />
                        {errors.max_uses && <ErrorMessage errorMessage={errors.max_uses.message} />}
                    </div>
                    <div className="field">
                        <label htmlFor="promo-field-expires">Действует до</label>
                        <input id="promo-field-expires" type="date" autoComplete="off" {...register("expires_at")} />
                        {errors.expires_at && <ErrorMessage errorMessage={errors.expires_at.message} />}
                    </div>
                    <label className="checkbox-field" htmlFor="promo-field-active">
                        <input id="promo-field-active" type="checkbox" {...register("is_active")} />
                        <span>Промокод активен</span>
                    </label>
                </div>

                {serverError && <p className="server-error" role="alert">{serverError}</p>}

                <div className="modal-actions">
                    <button type="button" className="cancel-btn" onClick={handleClose} disabled={loading}>Отмена</button>
                    <button type="submit" className="save-btn" disabled={loading}>
                        {loading ? "Сохраняем…" : "Сохранить"}
                    </button>
                </div>
            </form>
        </div>
    )
}

const AdminPromoCodesContainer = ({ className }) => {
    const dispatch = useDispatch()
    const promoCodes = useSelector(selectorAdminData)

    const [isModalOpen, setIsModalOpen] = useState(false)
    const [editingPromo, setEditingPromo] = useState(null)
    const [deletingId, setDeletingId] = useState(null)
    const [listError, setListError] = useState("")

    if (!Array.isArray(promoCodes)) {
        return <Loader />
    }

    const today = getTodayIso()

    const handleAdd = () => {
        setListError("")
        setEditingPromo(null)
        setIsModalOpen(true)
    }

    const handleEdit = (promo) => {
        setListError("")
        setEditingPromo(promo)
        setIsModalOpen(true)
    }

    const handleDelete = async (promo) => {
        if (deletingId) return

        setDeletingId(promo._id)
        setListError("")

        try {
            const loaded = await deleteAdminData("promo-codes", promo._id)
            if (loaded.error) {
                setListError(loaded.error)
                return
            }
            dispatch(actionAdminData(loaded.data))
        } catch {
            setListError("Не удалось удалить промокод. Попробуйте позже")
        } finally {
            setDeletingId(null)
        }
    }

    return (
        <div className={className}>
            <div className="section-head">
                <h2>Промокоды</h2>
                <Button className="btn-add-promo" onClick={handleAdd}>Добавить промокод</Button>
            </div>

            {listError && <p className="server-error" role="alert">{listError}</p>}

            {promoCodes.length === 0 ? (
                <div className="empty"><p>Промокодов пока нет</p></div>
            ) : (
                <div className="promo-rows">
                    {promoCodes.map(promo => {
                        const state = getPromoState(promo, today)

                        return (
                            <article className="promo-row" key={promo._id}>
                                <div className="promo-main">
                                    <span className="promo-code">{promo.code}</span>
                                    <span className="promo-discount">−{promo.discount_percent}%</span>
                                    <span className={`promo-state ${state.tone}`}>{state.label}</span>
                                    <span className="promo-id">ID {promo._id}</span>
                                </div>

                                <div className="promo-meta">
                                    <span>Мин. сумма: {promo.min_order_total > 0 ? formatPrice(promo.min_order_total) : "нет"}</span>
                                    <span>
                                        Использований: {promo.max_uses !== null ? `${promo.used_count} из ${promo.max_uses}` : `${promo.used_count}, без лимита`}
                                    </span>
                                    <span>{promo.expires_at ? `Действует до ${formatDateOnly(promo.expires_at)}` : "Без срока действия"}</span>
                                </div>

                                <div className="promo-actions">
                                    <button
                                        type="button"
                                        className="action-btn"
                                        onClick={() => handleEdit(promo)}
                                        aria-label={`Редактировать промокод: ${promo.code}`}
                                    >
                                        Редактировать
                                    </button>
                                    <button
                                        type="button"
                                        className="action-btn danger"
                                        onClick={() => handleDelete(promo)}
                                        disabled={deletingId === promo._id}
                                        aria-label={`Удалить промокод: ${promo.code}`}
                                    >
                                        {deletingId === promo._id ? "Удаляем…" : "Удалить"}
                                    </button>
                                </div>
                            </article>
                        )
                    })}
                </div>
            )}

            {isModalOpen && (
                <PromoModal
                    key={editingPromo ? editingPromo._id : "new"}
                    promo={editingPromo}
                    onClose={() => setIsModalOpen(false)}
                    onSaved={(list) => {
                        dispatch(actionAdminData(list))
                        setIsModalOpen(false)
                    }}
                />
            )}
        </div>
    )
}

export const AdminPromoCodes = styled(AdminPromoCodesContainer)`
    display: flex;
    flex-direction: column;
    gap: 16px;
    position: relative;

    .section-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 12px;
    }

    .section-head h2 {
        font-size: 22px;
        font-weight: 700;
        letter-spacing: -0.01em;
    }

    .server-error {
        align-self: flex-start;
        padding: 10px 12px;
        border-radius: var(--radius-sm);
        background-color: var(--danger-tint);
        color: var(--danger);
        font-size: 14px;
        line-height: 1.4;
    }

    .empty {
        padding: 28px 20px;
        text-align: center;
        background-color: var(--surface);
        border: 1px dashed var(--border-strong);
        border-radius: var(--radius-lg);
        color: var(--muted);
    }

    .promo-rows {
        display: flex;
        flex-direction: column;
        padding: 4px 20px;
        background-color: var(--surface);
        border: 1px solid var(--border);
        border-radius: var(--radius-lg);
    }

    .promo-row {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 14px 0;
        border-bottom: 1px solid var(--border);
    }

    .promo-row:last-child {
        border-bottom: 0;
    }

    .promo-main {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 8px 10px;
    }

    .promo-code {
        padding: 2px 10px;
        border-radius: 8px;
        background-color: var(--surface-muted);
        font-size: 15px;
        font-weight: 800;
        letter-spacing: 0.04em;
    }

    .promo-discount {
        padding: 3px 10px;
        border-radius: 999px;
        background-color: var(--accent-tint);
        color: var(--accent);
        font-size: 13px;
        font-weight: 700;
        white-space: nowrap;
    }

    .promo-state {
        padding: 3px 10px;
        border-radius: 999px;
        font-size: 12px;
        font-weight: 600;
        white-space: nowrap;
    }

    .promo-state.active {
        background-color: #e4f3e7;
        color: #1e6b3a;
    }

    .promo-state.used {
        background-color: #fff3c4;
        color: #6b5300;
    }

    .promo-state.off {
        background-color: var(--danger-tint);
        color: var(--danger);
    }

    .promo-id {
        margin-left: auto;
        font-size: 12px;
        color: var(--muted);
        white-space: nowrap;
    }

    .promo-meta {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 18px;
        font-size: 13px;
        color: var(--muted);
    }

    .promo-actions {
        display: flex;
        gap: 8px;
    }

    .action-btn {
        padding: 6px 10px;
        border-radius: 10px;
        font-size: 13px;
        font-weight: 500;
        color: var(--muted);
        cursor: pointer;
        transition: background-color 0.15s ease, color 0.15s ease;
    }

    .action-btn:hover:not(:disabled) {
        background-color: var(--accent-tint);
        color: var(--accent);
    }

    .action-btn.danger:hover:not(:disabled) {
        background-color: var(--danger-tint);
        color: var(--danger);
    }

    .action-btn:disabled {
        opacity: 0.5;
        cursor: default;
    }

    .promo-modal {
        position: fixed;
        inset: 0;
        z-index: 50;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 24px;
        background-color: rgba(15, 23, 20, 0.45);
        backdrop-filter: blur(4px);
    }

    .modal-card {
        width: min(640px, 100%);
        max-height: 90vh;
        overflow-y: auto;
        padding: 26px;
        display: flex;
        flex-direction: column;
        gap: 18px;
        background-color: var(--surface);
        border-radius: 24px;
        box-shadow: var(--shadow-pop);
    }

    .modal-head h3 {
        font-size: 20px;
        font-weight: 800;
        letter-spacing: -0.01em;
    }

    .modal-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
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
        height: 44px;
        padding: 0 12px;
        border: 1px solid var(--border-strong);
        border-radius: var(--radius-sm);
        background-color: #fff;
        font-size: 15px;
        color: var(--ink);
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

    .checkbox-field {
        grid-column: 1 / -1;
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 14px;
        font-weight: 500;
        cursor: pointer;
    }

    .checkbox-field input {
        width: 18px;
        height: 18px;
        accent-color: var(--accent);
        cursor: pointer;
    }

    .modal-actions {
        display: flex;
        justify-content: flex-end;
        gap: 10px;
    }

    .modal-actions button {
        height: 44px;
        padding: 0 20px;
        border-radius: 12px;
        font-size: 15px;
        font-weight: 600;
        cursor: pointer;
        transition: background-color 0.15s ease, border-color 0.15s ease;
    }

    .modal-actions button:disabled {
        opacity: 0.6;
        cursor: default;
    }

    .cancel-btn {
        background-color: var(--surface);
        border: 1px solid var(--border-strong);
        color: var(--ink);
    }

    .cancel-btn:hover:not(:disabled) {
        background-color: var(--surface-muted);
    }

    .save-btn {
        background-color: var(--accent);
        color: #fff;
    }

    .save-btn:hover:not(:disabled) {
        background-color: var(--accent-hover);
    }

    @media (max-width: 640px) {
        .promo-rows {
            padding: 4px 14px;
        }

        .promo-modal {
            padding: 12px;
        }

        .modal-card {
            padding: 20px;
        }

        .modal-grid {
            grid-template-columns: 1fr;
        }

        .modal-actions {
            flex-direction: column-reverse;
        }

        .modal-actions button {
            width: 100%;
        }
    }
`
