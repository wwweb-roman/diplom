import styled from "styled-components"
import { useRef, useState } from "react"
import { useDispatch, useSelector } from "react-redux"
import { Loader } from "../Loader/Loader"
import { AutocompleteInput } from "../AutocompleteInput/AutocompleteInput"
import TagSVG from "../../assets/svg/tag.svg?react"
import { deleteAdminData, postAdminData, putAdminData } from "../../api"
import { actionAdminData } from "../../actions"
import { selectorAdminData } from "../../selectors"
import { useModalFocusTrap } from "../../hooks"
import {
    formatPrice,
    filterUnusedSuggestions,
    COLLECTION_TITLE_SUGGESTIONS,
    COLLECTION_SUBTITLE_SUGGESTIONS,
    COLLECTION_BADGE_SUGGESTIONS
} from "../../utils"

const RULE_OPTIONS = [
    { value: "hit", label: "Хиты продаж — по продажам и рейтингу" },
    { value: "new", label: "Новинки — сначала новые товары" },
    { value: "discounted", label: "Скидки — по размеру скидки" },
    { value: "price_max", label: "До цены — товары не дороже лимита" }
]

const RULE_LABELS = Object.fromEntries(RULE_OPTIONS.map((option) => [option.value, option.label.split(" — ")[0]]))

const pluralizeProducts = (count) => {
    const mod10 = count % 10
    const mod100 = count % 100
    if (mod10 === 1 && mod100 !== 11) return `${count} товар`
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${count} товара`
    return `${count} товаров`
}

const EMPTY_FORM = {
    title: "",
    subtitle: "",
    badge_text: "",
    rule: "hit",
    filter_value: "",
    sort_order: "0",
    is_active: true
}

const toFormValues = (collection) => collection
    ? {
        title: collection.title,
        subtitle: collection.subtitle || "",
        badge_text: collection.badge_text || "",
        rule: collection.rule,
        filter_value: collection.filter_value === null || collection.filter_value === undefined
            ? ""
            : String(collection.filter_value),
        sort_order: String(collection.sort_order ?? 0),
        is_active: Boolean(collection.is_active)
    }
    : { ...EMPTY_FORM }

const AdminCollectionsContainer = ({ className }) => {
    const dispatch = useDispatch()
    const collections = useSelector(selectorAdminData)

    const [formOpen, setFormOpen] = useState(false)
    const [editing, setEditing] = useState(null)
    const [form, setForm] = useState(EMPTY_FORM)
    const [formError, setFormError] = useState("")
    const [listError, setListError] = useState("")
    const [saving, setSaving] = useState(false)
    const [deletingId, setDeletingId] = useState(null)
    const dialogRef = useRef(null)

    const closeForm = () => {
        if (saving) return
        setFormOpen(false)
        setFormError("")
    }

    // Доступность модалки: Escape закрывает (если не идёт сохранение), Tab ходит по кругу
    useModalFocusTrap(dialogRef, closeForm, formOpen)

    if (!Array.isArray(collections)) return <Loader />

    const setField = (field, value) => setForm((previous) => ({ ...previous, [field]: value }))

    const openCreate = () => {
        setEditing(null)
        setForm({ ...EMPTY_FORM })
        setFormError("")
        setFormOpen(true)
    }

    const openEdit = (collection) => {
        setEditing(collection)
        setForm(toFormValues(collection))
        setFormError("")
        setFormOpen(true)
    }

    // Не подсказываем названия, подзаголовки и бейджи, которые уже есть у других подборок
    const otherCollections = collections.filter((item) => !editing || item._id !== editing._id)
    const titleSuggestions = filterUnusedSuggestions(
        COLLECTION_TITLE_SUGGESTIONS,
        otherCollections.map((item) => item.title),
        form.title
    )
    const subtitleSuggestions = filterUnusedSuggestions(
        COLLECTION_SUBTITLE_SUGGESTIONS,
        otherCollections.map((item) => item.subtitle),
        form.subtitle
    )
    const badgeSuggestions = filterUnusedSuggestions(
        COLLECTION_BADGE_SUGGESTIONS,
        otherCollections.map((item) => item.badge_text),
        form.badge_text
    )

    const handleSubmit = async (event) => {
        event.preventDefault()
        if (saving) return

        const title = form.title.trim()
        if (title.length < 2) {
            setFormError("Название подборки должно быть от 2 до 100 символов")
            return
        }
        if (form.subtitle.trim().length > 200) {
            setFormError("Подзаголовок не длиннее 200 символов")
            return
        }
        if (form.badge_text.trim().length > 40) {
            setFormError("Текст бейджа не длиннее 40 символов")
            return
        }

        let filterValue = null
        if (form.rule === "price_max") {
            const value = Number(form.filter_value)
            if (!Number.isInteger(value) || value < 1) {
                setFormError("Укажите максимальную цену целым числом больше нуля")
                return
            }
            filterValue = value
        }

        const sortOrder = Number(form.sort_order)
        if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 1000) {
            setFormError("Порядок сортировки — целое число от 0 до 1000")
            return
        }

        const payload = {
            title,
            subtitle: form.subtitle.trim(),
            badge_text: form.badge_text.trim(),
            rule: form.rule,
            filter_value: filterValue,
            sort_order: sortOrder,
            is_active: Boolean(form.is_active)
        }

        setSaving(true)
        setFormError("")
        try {
            const result = editing
                ? await putAdminData("collections", { ...payload, _id: editing._id })
                : await postAdminData("collections", payload)
            if (result.error) {
                setFormError(result.error)
                return
            }
            dispatch(actionAdminData(result.data))
            setFormOpen(false)
            setEditing(null)
        } catch {
            setFormError("Не удалось сохранить подборку. Попробуйте позже")
        } finally {
            setSaving(false)
        }
    }

    const handleDelete = async (collection) => {
        if (deletingId) return
        setDeletingId(collection._id)
        setListError("")
        try {
            const result = await deleteAdminData("collections", collection._id)
            if (result.error) {
                setListError(result.error)
                return
            }
            dispatch(actionAdminData(result.data))
        } catch {
            setListError("Не удалось удалить подборку")
        } finally {
            setDeletingId(null)
        }
    }

    return (
        <div className={className}>
            <div className="section-head">
                <div>
                    <h2>Подборки</h2>
                    <p className="section-note">Баннеры на главной странице: правило отбора товаров и оформление карточки.</p>
                </div>
                <button type="button" className="add-btn" onClick={openCreate}>Добавить подборку</button>
            </div>

            {listError && <p className="list-error" role="alert">{listError}</p>}

            {collections.length === 0 ? (
                <div className="empty"><p>Подборок пока нет — добавьте первую.</p></div>
            ) : (
                <div className="collection-rows">
                    {collections.map((collection) => (
                        <article className="collection-row" key={collection._id}>
                            <div className="row-main">
                                <div className="row-title-line">
                                    <h3>{collection.title}</h3>
                                    <span className={collection.is_active ? "status active" : "status off"}>
                                        {collection.is_active ? "Активна" : "Выключена"}
                                    </span>
                                </div>
                                <p className="row-subtitle">{collection.subtitle || "Без подзаголовка"}</p>
                                <p className="row-meta">
                                    {RULE_LABELS[collection.rule] || collection.rule}
                                    {collection.rule === "price_max" && collection.filter_value
                                        ? ` · до ${formatPrice(collection.filter_value)}`
                                        : ""}
                                    {` · ${pluralizeProducts(collection.products_count)} · порядок ${collection.sort_order}`}
                                    {collection.badge_text ? ` · бейдж «${collection.badge_text}»` : ""}
                                </p>
                            </div>
                            <div className="row-actions">
                                <button
                                    type="button"
                                    className="edit-btn"
                                    onClick={() => openEdit(collection)}
                                    aria-label={`Редактировать подборку: ${collection.title}`}
                                >
                                    Изменить
                                </button>
                                <button
                                    type="button"
                                    className="delete-btn"
                                    onClick={() => handleDelete(collection)}
                                    disabled={deletingId === collection._id}
                                    aria-label={`Удалить подборку: ${collection.title}`}
                                >
                                    {deletingId === collection._id ? "Удаляем…" : "Удалить"}
                                </button>
                            </div>
                        </article>
                    ))}
                </div>
            )}

            {formOpen && (
                <div
                    className="collection-modal"
                    role="dialog"
                    aria-modal="true"
                    aria-label={editing ? "Редактирование подборки" : "Новая подборка"}
                    ref={dialogRef}
                    onClick={(event) => { if (event.target === event.currentTarget) closeForm() }}
                >
                    <form className="modal-card" onSubmit={handleSubmit} noValidate>
                        <h3>{editing ? "Редактирование подборки" : "Новая подборка"}</h3>

                        <div className="field">
                            <label htmlFor="collection-title">Название</label>
                            <AutocompleteInput
                                id="collection-title"
                                type="text"
                                maxLength={100}
                                value={form.title}
                                onChange={(event) => setField("title", event.target.value)}
                                placeholder="Например, Хиты продаж"
                                suggestions={titleSuggestions}
                                listboxLabel="Названия подборок"
                                icon={<TagSVG />}
                            />
                        </div>

                        <div className="field">
                            <label htmlFor="collection-subtitle">Подзаголовок</label>
                            <AutocompleteInput
                                id="collection-subtitle"
                                type="text"
                                maxLength={200}
                                value={form.subtitle}
                                onChange={(event) => setField("subtitle", event.target.value)}
                                placeholder="Короткое описание подборки"
                                suggestions={subtitleSuggestions}
                                listboxLabel="Подзаголовки подборок"
                                icon={<TagSVG />}
                            />
                        </div>

                        <div className="grid-2">
                            <div className="field">
                                <label htmlFor="collection-badge">Текст бейджа</label>
                                <AutocompleteInput
                                    id="collection-badge"
                                    type="text"
                                    maxLength={40}
                                    value={form.badge_text}
                                    onChange={(event) => setField("badge_text", event.target.value)}
                                    placeholder="Например, Выгодно"
                                    suggestions={badgeSuggestions}
                                    listboxLabel="Тексты бейджей"
                                    icon={<TagSVG />}
                                />
                            </div>

                            <div className="field">
                                <label htmlFor="collection-sort-order">Порядок</label>
                                <input
                                    id="collection-sort-order"
                                    type="number"
                                    min="0"
                                    max="1000"
                                    value={form.sort_order}
                                    onChange={(event) => setField("sort_order", event.target.value)}
                                />
                            </div>
                        </div>

                        <div className="field">
                            <label htmlFor="collection-rule">Правило отбора товаров</label>
                            <select
                                id="collection-rule"
                                value={form.rule}
                                onChange={(event) => setField("rule", event.target.value)}
                            >
                                {RULE_OPTIONS.map((option) => (
                                    <option key={option.value} value={option.value}>{option.label}</option>
                                ))}
                            </select>
                        </div>

                        {form.rule === "price_max" && (
                            <div className="field">
                                <label htmlFor="collection-filter-value">Максимальная цена, ₽</label>
                                <input
                                    id="collection-filter-value"
                                    type="number"
                                    min="1"
                                    value={form.filter_value}
                                    onChange={(event) => setField("filter_value", event.target.value)}
                                    placeholder="Например, 2000"
                                />
                            </div>
                        )}

                        <label className="check-row">
                            <input
                                type="checkbox"
                                checked={form.is_active}
                                onChange={(event) => setField("is_active", event.target.checked)}
                            />
                            <span>Показывать на главной странице</span>
                        </label>

                        {formError && <p className="form-error" role="alert">{formError}</p>}

                        <div className="modal-actions">
                            <button type="button" className="cancel-btn" onClick={closeForm} disabled={saving}>Отмена</button>
                            <button type="submit" className="save-btn" disabled={saving}>
                                {saving ? "Сохраняем…" : editing ? "Сохранить" : "Создать"}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    )
}

export const AdminCollections = styled(AdminCollectionsContainer)`
    display: flex;
    flex-direction: column;
    gap: 16px;

    .section-head {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 16px;
        flex-wrap: wrap;
    }

    .section-head h2 {
        font-size: 22px;
        font-weight: 700;
        letter-spacing: -0.01em;
    }

    .section-note {
        margin-top: 4px;
        font-size: 13px;
        color: var(--muted);
    }

    .add-btn {
        height: 40px;
        padding: 0 16px;
        border-radius: 12px;
        background-color: var(--accent);
        color: #fff;
        font-size: 14px;
        font-weight: 600;
        white-space: nowrap;
        cursor: pointer;
        transition: background-color 0.15s ease;
    }

    .add-btn:hover {
        background-color: var(--accent-hover);
    }

    .list-error,
    .form-error {
        padding: 10px 12px;
        border-radius: var(--radius-sm);
        background-color: var(--danger-tint);
        color: var(--danger);
        font-size: 13px;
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

    .collection-rows {
        display: flex;
        flex-direction: column;
        padding: 4px 20px;
        background-color: var(--surface);
        border: 1px solid var(--border);
        border-radius: var(--radius-lg);
    }

    .collection-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
        padding: 14px 0;
        border-bottom: 1px solid var(--border);
    }

    .collection-row:last-child {
        border-bottom: 0;
    }

    .row-main {
        flex: 1;
        min-width: 0;
    }

    .row-title-line {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 8px;
    }

    .row-title-line h3 {
        font-size: 15px;
        font-weight: 600;
        overflow-wrap: anywhere;
    }

    .status {
        padding: 2px 9px;
        border-radius: 999px;
        font-size: 11px;
        font-weight: 600;
        white-space: nowrap;
        background-color: var(--accent-tint);
        color: var(--accent);
    }

    .status.off {
        background-color: var(--surface-muted);
        color: var(--muted);
    }

    .row-subtitle {
        margin-top: 3px;
        font-size: 13px;
        color: var(--muted);
        overflow-wrap: anywhere;
    }

    .row-meta {
        margin-top: 4px;
        font-size: 12px;
        line-height: 1.45;
        color: var(--muted);
    }

    .row-actions {
        display: flex;
        align-items: center;
        gap: 4px;
        flex-shrink: 0;
    }

    .edit-btn,
    .delete-btn {
        padding: 6px 10px;
        border-radius: 10px;
        font-size: 13px;
        font-weight: 500;
        cursor: pointer;
        transition: background-color 0.15s ease, color 0.15s ease;
    }

    .edit-btn {
        color: var(--accent);
    }

    .edit-btn:hover {
        background-color: var(--accent-tint);
    }

    .delete-btn {
        color: var(--muted);
    }

    .delete-btn:hover:not(:disabled) {
        background-color: var(--danger-tint);
        color: var(--danger);
    }

    .delete-btn:disabled {
        opacity: 0.5;
        cursor: default;
    }

    .collection-modal {
        position: fixed;
        inset: 0;
        z-index: 1000;
        display: flex;
        align-items: flex-start;
        justify-content: center;
        padding: 48px 16px 24px;
        overflow-y: auto;
        background-color: rgba(22, 33, 29, 0.55);
        backdrop-filter: blur(3px);
    }

    .modal-card {
        width: min(560px, 100%);
        display: flex;
        flex-direction: column;
        gap: 14px;
        padding: 22px;
        background-color: var(--surface);
        border-radius: var(--radius-lg);
        box-shadow: var(--shadow-pop);
    }

    .modal-card h3 {
        font-size: 20px;
        font-weight: 700;
        letter-spacing: -0.01em;
    }

    .grid-2 {
        display: grid;
        grid-template-columns: minmax(0, 1.4fr) minmax(0, 0.6fr);
        gap: 12px;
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

    .field input,
    .field select {
        width: 100%;
        height: 42px;
        padding: 0 12px;
        border: 1px solid var(--border-strong);
        border-radius: var(--radius-sm);
        background-color: #fff;
        color: var(--ink);
        font-size: 14px;
    }

    .field input:focus,
    .field select:focus {
        outline: 0;
        border-color: var(--accent);
        box-shadow: 0 0 0 3px rgba(14, 92, 68, 0.14);
    }

    .check-row {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 14px;
        cursor: pointer;
    }

    .check-row input {
        width: 17px;
        height: 17px;
        accent-color: var(--accent);
        cursor: pointer;
    }

    .modal-actions {
        display: flex;
        justify-content: flex-end;
        gap: 10px;
        margin-top: 2px;
    }

    .cancel-btn,
    .save-btn {
        height: 42px;
        padding: 0 18px;
        border-radius: 12px;
        font-size: 14px;
        font-weight: 600;
        cursor: pointer;
    }

    .cancel-btn {
        border: 1px solid var(--border-strong);
        background-color: var(--surface);
        color: var(--ink);
    }

    .cancel-btn:hover:not(:disabled) {
        border-color: var(--ink);
        background-color: var(--surface-muted);
    }

    .save-btn {
        background-color: var(--accent);
        color: #fff;
    }

    .save-btn:hover:not(:disabled) {
        background-color: var(--accent-hover);
    }

    .cancel-btn:disabled,
    .save-btn:disabled {
        opacity: 0.55;
        cursor: default;
    }

    @media (max-width: 640px) {
        .collection-rows {
            padding: 4px 14px;
        }

        .collection-row {
            flex-direction: column;
            align-items: flex-start;
            gap: 8px;
        }

        .row-actions {
            margin-left: -10px;
        }

        .grid-2 {
            grid-template-columns: 1fr;
        }

        .modal-actions {
            flex-direction: column-reverse;
        }

        .cancel-btn,
        .save-btn {
            width: 100%;
        }
    }
`
