import styled from "styled-components"
import { useDispatch, useSelector } from "react-redux"
import { useMemo, useRef, useState } from "react"
import { postAdminData, putAdminData } from "../../api"
import { actionAdminData, actionShowModalAdmin } from "../../actions"
import { selectorActiveEditableContent, selectorCategories, selectorAdminData } from "../../selectors"
import { useForm } from "react-hook-form"
import { yupResolver } from "@hookform/resolvers/yup"
import * as yup from "yup"
import { ErrorMessage } from "../ErrorMessage/ErrorMessage"
import { Loader } from "../Loader/Loader"
import { FormAutocomplete } from "../AutocompleteInput/AutocompleteInput"
import { PasswordInput } from "../PasswordInput/PasswordInput"
import { useModalFocusTrap } from "../../hooks"
import UserSVG from "../../assets/svg/user.svg?react"
import MailSVG from "../../assets/svg/mail.svg?react"
import ImageSVG from "../../assets/svg/image.svg?react"
import { NAME_SUGGESTIONS, buildEmailSuggestions } from "../../utils"

// При создании пароль обязателен, при редактировании — необязателен (пустое поле = не менять)
const getUserSchema = (isEdit) => yup.object().shape({
    _id: yup
        .string()
        .optional()
        .transform(() => undefined),
    name: yup
        .string()
        .required("Заполните имя")
        .matches(/^[a-zA-Zа-яА-ЯёЁ\s-]+$/, "Неверное имя. Допускаются буквы, пробел и дефис")
        .min(3, "Неверное имя. Допускается минимум 3 символа")
        .max(20, "Неверное имя. Допускается максимум 20 символов"),
    login: yup
        .string()
        .required("Заполните логин")
        .matches(/^[a-zA-Z0-9_]+$/, "Неверный логин. Допускаются буквы и цифры")
        .min(3, "Неверный логин. Допускается минимум 3 символа")
        .max(20, "Неверный логин. Допускается максимум 20 символов"),
    email: yup
        .string()
        .trim()
        .transform((value) => (value === "" ? undefined : value))
        .email("Неверный e-mail")
        .max(100, "Слишком длинный e-mail")
        .optional(),
    password: isEdit
        ? yup
            .string()
            .transform((value) => (value === "" ? undefined : value))
            .min(6, "Пароль должен быть от 6 до 60 символов")
            .max(60, "Пароль должен быть от 6 до 60 символов")
            .optional()
        : yup
            .string()
            .required("Заполните пароль")
            .min(6, "Пароль должен быть от 6 до 60 символов")
            .max(60, "Пароль должен быть от 6 до 60 символов"),
    role: yup
        .number()
        .required("Заполните роль"),
})

const ProductSchema = yup.object().shape({
    _id: yup
        .string()
        .optional()
        .transform(() => undefined),
    title: yup
        .string()
        .required("Заполните заголовок")
        .matches(/^[a-zA-Zа-яА-ЯёЁ0-9\s\-.,()]+$/, "Неверный заголовок. Допускаются буквы, цифры и знаки препинания")
        .min(3, "Неверный заголовок. Допускается минимум 3 символа")
        .max(100, "Неверный заголовок. Допускается максимум 100 символов"),
    price: yup
        .number()
        .required("Заполните цену")
        .min(3, "Неверная цена. Допускается минимум 3 символа")
        .max(1000000000, "Неверная цена. Допускается максимум 1000000000"),
    image_url: yup
        .string()
        .required("Заполните url картинки"),
    count: yup
        .number()
        .required("Заполните количество товара")
        .min(1, "Неверное количество. Допускается минимум 1 символ")
        .max(5000, "Неверное количество. Допускается максимум 5000"),
    category: yup
        .number()
        .required("Заполните категорию"),
    discount: yup
        .number()
        .required("Заполните скидку")
        .min(0, "Неверная скидка. Допускается минимум 0")
        .max(100, "Неверная скидка. Допускается максимум 100"),
    description: yup
        .string()
        .max(2000, "Описание не длиннее 2000 символов")
        .optional(),
    specs: yup
        .string()
        .optional()
        .test(
            "specs-format",
            "Каждая строка должна быть в формате «Название: значение»",
            (value) => !value || value
                .split("\n")
                .map((line) => line.trim())
                .filter(Boolean)
                .every((line) => {
                    const separator = line.indexOf(":")
                    return separator > 0 && line.slice(separator + 1).trim().length > 0
                })
        ),
    __v: yup
        .string()
        .optional()
        .transform(() => undefined),
})

const CategorySchema = yup.object().shape({
    _id: yup
        .string()
        .optional()
        .transform(() => undefined),
    title: yup
        .string()
        .required("Заполните заголовок")
        .matches(/^[a-zA-Zа-яА-ЯёЁ\s]+$/, "Неверный заголовок. Допускаются буквы")
        .min(3, "Неверный заголовок. Допускается минимум 3 символа")
        .max(50, "Неверный заголовок. Допускается максимум 50 символов"),
    name: yup
        .string()
        .required("Заполните имя")
        .min(3, "Неверное имя. Допускается минимум 3 символ")
        .max(15, "Неверное имя. Допускается максимум 15 символа"),
    __v: yup
        .string()
        .optional()
        .transform(() => undefined),
})

const ENTITY_TITLES = {
    users: "Пользователь",
    products: "Товар",
    categories: "Категория"
}

const FIELD_LABELS = {
    name: "Имя",
    login: "Логин",
    email: "E-mail",
    password: "Пароль",
    role: "Роль",
    title: "Название",
    price: "Цена, ₽",
    image_url: "Ссылка на изображение",
    count: "Количество, шт.",
    category: "Категория",
    discount: "Скидка, %",
    description: "Описание",
    specs: "Характеристики (каждая строка: Название: значение)"
}

const HIDDEN_FIELDS = ["_id", "createdAt", "updatedAt", "__v"]
const WIDE_FIELDS = ["title", "description", "specs", "image_url"]
const TEXTAREA_FIELDS = ["description", "specs"]
const NUMERIC_FIELDS = ["price", "count", "discount"]
const FIELD_ORDER = ["title", "name", "login", "email", "password", "role", "price", "count", "category", "discount", "description", "specs", "image_url"]

const specsToText = (specs) => Array.isArray(specs)
    ? specs.map((spec) => `${spec.name}: ${spec.value}`).join("\n")
    : ""

const textToSpecs = (text) => (text || "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
        const separator = line.indexOf(":")
        return { name: line.slice(0, separator).trim(), value: line.slice(separator + 1).trim() }
    })

// Характеристики хранятся массивом, а в форме редактируются как многострочный текст
const toFormValues = (content) => ({ ...content, specs: specsToText(content.specs) })

const ModalAdminEntityContainer = ({ className, type }) => {
    const activeEditableContent = useSelector(selectorActiveEditableContent)
    const categories = useSelector(selectorCategories)
    const adminData = useSelector(selectorAdminData)

    // Для поля «Ссылка на изображение» подсказываем уже используемые в каталоге картинки товаров
    const imageSuggestions = useMemo(() => (
        Array.isArray(adminData)
            ? adminData
                .filter((item) => item && typeof item.image_url === "string" && item.image_url.trim())
                .map((item) => ({
                    value: item.image_url.trim(),
                    label: item.image_url.trim(),
                    hint: item.title || ""
                }))
            : []
    ), [adminData])
    // Модалка монтируется заново при каждом открытии, поэтому способ сохранения
    // (создание или редактирование) можно определить один раз при инициализации
    const [method] = useState(() =>
        activeEditableContent.name || activeEditableContent.title ? "PUT" : "POST"
    )
    const [loading, setLoading] = useState(false)
    const [serverError, setServerError] = useState("")

    const getValidationSchema = () => {
        if (type === "users") return getUserSchema(method === "PUT")
        if (type === "products") return ProductSchema
        if (type === "categories") return CategorySchema
        return yup.object().shape({})
    }

    const validationSchema = getValidationSchema()

    const { register,
        handleSubmit,
        control,
        formState: { errors } } = useForm({
            defaultValues: toFormValues(activeEditableContent),
            resolver: yupResolver(validationSchema)
        })

    const dispatch = useDispatch()
    const modalRef = useRef(null)

    const handleClickCancel = () => {
        if (loading) return
        dispatch(actionShowModalAdmin(false))
    }

    // Доступность модалки: Escape закрывает (если не идёт сохранение), Tab ходит по кругу
    useModalFocusTrap(modalRef, handleClickCancel, true)

    const handleClickFetch = async (data) => {
        setLoading(true)
        setServerError("")

        try {
            // Характеристики из текста превращаем в массив { name, value }
            const preparedData = type === "products"
                ? { ...data, specs: textToSpecs(data.specs), description: data.description || "" }
                : data

            const loaded = method == "POST"
                ? await postAdminData(type, preparedData)
                : await putAdminData(type, { ...preparedData, _id: activeEditableContent._id })

            if (loaded.error) {
                setServerError(loaded.error)
                return
            }

            dispatch(actionAdminData(loaded.data))
            dispatch(actionShowModalAdmin(false))
        } catch (e) {
            setServerError(e.message)
        } finally {
            setLoading(false)
        }
    }

    // Подсказки только для полей, где есть осмысленный справочник (имена, e-mail, картинки товаров)
    const getAutocompleteProps = (key) => {
        if (type === "users" && key === "name") {
            return { suggestions: NAME_SUGGESTIONS, listboxLabel: "Имена", icon: <UserSVG /> }
        }
        if (type === "users" && key === "email") {
            return {
                type: "email",
                suggestions: buildEmailSuggestions,
                listboxLabel: "Домены e-mail",
                icon: <MailSVG />
            }
        }
        if (type === "products" && key === "image_url") {
            return { suggestions: imageSuggestions, listboxLabel: "Изображения товаров", icon: <ImageSVG /> }
        }
        return null
    }

    const entityTitle = ENTITY_TITLES[type] || type
    const fieldKeys = Object.keys(activeEditableContent)
        .filter(key => !HIDDEN_FIELDS.includes(key))
        .sort((a, b) => {
            const indexA = FIELD_ORDER.indexOf(a)
            const indexB = FIELD_ORDER.indexOf(b)
            return (indexA === -1 ? FIELD_ORDER.length : indexA) - (indexB === -1 ? FIELD_ORDER.length : indexB)
        })

    return (
        <div className={className} role="dialog" aria-modal="true" aria-label={entityTitle} ref={modalRef}>
            {loading ? <div className="modal"><Loader /></div> :
                <form className="modal" onSubmit={handleSubmit(handleClickFetch)} noValidate>
                    <div className="modal-head">
                        <h2>{method === "PUT" ? `${entityTitle}: редактирование` : `Новый ${entityTitle.toLowerCase()}`}</h2>
                        {method === "PUT" && activeEditableContent._id !== undefined &&
                            <p className="modal-id">ID {activeEditableContent._id}</p>}
                    </div>

                    <div className="items">
                        {fieldKeys.map((key) => {
                            const autocompleteProps = getAutocompleteProps(key)
                            return (
                                <div className={WIDE_FIELDS.includes(key) ? "block-label-input wide" : "block-label-input"} key={key}>
                                    <label htmlFor={`field-${key}`}>
                                        {key === "password" && method === "PUT"
                                            ? "Новый пароль (необязательно)"
                                            : FIELD_LABELS[key] || key}
                                    </label>

                                    {key === "role" ? (
                                        <select id={`field-${key}`} {...register(key)}>
                                            <option value="0">Администратор</option>
                                            <option value="1">Модератор</option>
                                            <option value="2">Пользователь</option>
                                        </select>
                                    ) : key === "category" ? (
                                        <select id={`field-${key}`} {...register(key)}>
                                            <option value="">Выберите категорию</option>
                                            {categories.map(category => (
                                                <option key={category._id} value={category._id}>{category.name}</option>
                                            ))}
                                        </select>
                                    ) : key === "password" ? (
                                        <PasswordInput
                                            id={`field-${key}`}
                                            autoComplete="new-password"
                                            {...register(key)}
                                        />
                                    ) : TEXTAREA_FIELDS.includes(key) ? (
                                        <textarea
                                            id={`field-${key}`}
                                            rows={key === "description" ? 3 : 4}
                                            placeholder={key === "specs" ? "Экран: 6.5″ OLED\nПамять: 256 ГБ" : undefined}
                                            {...register(key)}
                                        />
                                    ) : autocompleteProps ? (
                                        <FormAutocomplete
                                            control={control}
                                            name={key}
                                            id={`field-${key}`}
                                            autoComplete={key === "email" ? "email" : "off"}
                                            {...autocompleteProps}
                                        />
                                    ) : (
                                        <input
                                            id={`field-${key}`}
                                            type={key === "password" ? "password" : "text"}
                                            inputMode={NUMERIC_FIELDS.includes(key) ? "decimal" : undefined}
                                            autoComplete={key === "password" ? "new-password" : "off"}
                                            {...register(key)}
                                        />
                                    )}

                                    {errors[key] && <ErrorMessage errorMessage={errors[key].message} />}
                                </div>
                            )
                        })}
                    </div>

                    {serverError && <p className="server-error" role="alert">{serverError}</p>}

                    <div className="block-btn">
                        <button type="button" className="cancel-btn" onClick={handleClickCancel}>Отмена</button>
                        <button type="submit" className="save-btn">Сохранить</button>
                    </div>
                </form>}
        </div>
    )
}

export const ModalAdminEntity = styled(ModalAdminEntityContainer)`
    position: fixed;
    inset: 0;
    z-index: 50;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 24px;
    background-color: rgba(15, 23, 20, 0.45);
    backdrop-filter: blur(4px);

    .modal {
        position: relative;
        width: min(720px, 100%);
        max-height: 90vh;
        overflow-y: auto;
        padding: 28px;
        display: flex;
        flex-direction: column;
        gap: 20px;
        background-color: var(--surface);
        border-radius: 24px;
        box-shadow: var(--shadow-pop);
    }

    .modal-head {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 12px;
        flex-wrap: wrap;
    }

    .modal-head h2 {
        font-size: 22px;
        font-weight: 800;
        letter-spacing: -0.01em;
    }

    .modal-id {
        font-size: 13px;
        color: var(--muted);
    }

    .items {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 16px;
    }

    .block-label-input {
        display: flex;
        flex-direction: column;
        gap: 6px;
        min-width: 0;
    }

    .block-label-input.wide {
        grid-column: 1 / -1;
    }

    label {
        font-size: 13px;
        font-weight: 600;
        color: var(--ink);
    }

    input,
    select,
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

    input,
    select {
        height: 44px;
    }

    textarea {
        padding: 10px 12px;
        line-height: 1.5;
        resize: vertical;
        min-height: 84px;
    }

    textarea::placeholder {
        color: var(--muted);
        opacity: 0.75;
    }

    input:focus,
    select:focus,
    textarea:focus {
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
    }

    .block-btn {
        display: flex;
        justify-content: flex-end;
        gap: 10px;
        margin-top: 4px;
    }

    .block-btn button {
        height: 44px;
        padding: 0 20px;
        border-radius: 12px;
        font-size: 15px;
        font-weight: 600;
        cursor: pointer;
        transition: background-color 0.15s ease, border-color 0.15s ease;
    }

    .cancel-btn {
        background-color: var(--surface);
        border: 1px solid var(--border-strong);
        color: var(--ink);
    }

    .cancel-btn:hover {
        background-color: var(--surface-muted);
    }

    .save-btn {
        background-color: var(--accent);
        color: #fff;
    }

    .save-btn:hover {
        background-color: var(--accent-hover);
    }

    @media (max-width: 640px) {
        padding: 12px;

        .modal {
            padding: 20px;
        }

        .items {
            grid-template-columns: 1fr;
        }

        .block-btn {
            flex-direction: column-reverse;
        }

        .block-btn button {
            width: 100%;
        }
    }
`
