// Справочники и помощники для автодополнения полей форм

// Популярные имена для полей «Имя» (регистрация, профиль, получатель заказа, пользователь в админке)
export const NAME_SUGGESTIONS = [
    "Александр",
    "Алексей",
    "Алина",
    "Алиса",
    "Алла",
    "Анастасия",
    "Андрей",
    "Анна",
    "Антон",
    "Артём",
    "Артур",
    "Борис",
    "Вадим",
    "Валентина",
    "Валерия",
    "Василий",
    "Вера",
    "Виктор",
    "Виктория",
    "Виталий",
    "Владимир",
    "Владислав",
    "Галина",
    "Георгий",
    "Григорий",
    "Дарья",
    "Денис",
    "Дмитрий",
    "Евгений",
    "Евгения",
    "Егор",
    "Екатерина",
    "Елена",
    "Елизавета",
    "Жанна",
    "Захар",
    "Иван",
    "Игорь",
    "Илья",
    "Инна",
    "Ирина",
    "Карина",
    "Кирилл",
    "Ксения",
    "Лариса",
    "Лев",
    "Леонид",
    "Лидия",
    "Любовь",
    "Людмила",
    "Максим",
    "Маргарита",
    "Марина",
    "Мария",
    "Матвей",
    "Михаил",
    "Надежда",
    "Наталья",
    "Никита",
    "Николай",
    "Оксана",
    "Олег",
    "Ольга",
    "Павел",
    "Пётр",
    "Полина",
    "Роман",
    "Руслан",
    "Светлана",
    "Сергей",
    "Снежана",
    "София",
    "Станислав",
    "Степан",
    "Тамара",
    "Татьяна",
    "Тимур",
    "Ульяна",
    "Фёдор",
    "Эдуард",
    "Юлия",
    "Юрий",
    "Яна",
    "Ярослав"
]

const STREET_NAMES = [
    ["ул. Ленина", "улица"],
    ["ул. Мира", "улица"],
    ["ул. Советская", "улица"],
    ["ул. Тверская", "улица"],
    ["ул. Гагарина", "улица"],
    ["ул. Пушкина", "улица"],
    ["ул. Кирова", "улица"],
    ["ул. Горького", "улица"],
    ["ул. Садовая", "улица"],
    ["ул. Центральная", "улица"],
    ["ул. Молодёжная", "улица"],
    ["ул. Зелёная", "улица"],
    ["ул. Школьная", "улица"],
    ["ул. Лесная", "улица"],
    ["ул. Новая", "улица"],
    ["ул. Октябрьская", "улица"],
    ["ул. Комсомольская", "улица"],
    ["ул. Победы", "улица"],
    ["ул. Строителей", "улица"],
    ["ул. Космонавтов", "улица"],
    ["ул. Дружбы", "улица"],
    ["ул. Свободы", "улица"],
    ["ул. Полевая", "улица"],
    ["ул. Заречная", "улица"],
    ["ул. Берёзовая", "улица"],
    ["ул. Солнечная", "улица"],
    ["ул. Цветочная", "улица"],
    ["ул. Вишнёвая", "улица"],
    ["ул. Георгиевская", "улица"],
    ["ул. Арбат", "улица"],
    ["ул. Большая Дмитровка", "улица"],
    ["ул. Никольская", "улица"],
    ["ул. Пятницкая", "улица"],
    ["ул. Мясницкая", "улица"],
    ["ул. Баумана", "улица"],
    ["ул. Вайнера", "улица"],
    ["ул. Рубинштейна", "улица"],
    ["ул. Красная", "улица"],
    ["ул. Чапаева", "улица"],
    ["Невский пр-т", "проспект"],
    ["Ленинский пр-т", "проспект"],
    ["пр-т Мира", "проспект"],
    ["пр-т Победы", "проспект"],
    ["пр-т Ленина", "проспект"],
    ["Московский пр-т", "проспект"]
]

// Популярные улицы и проспекты для подсказок в поле адреса (номер дома покупатель дописывает сам)
export const STREET_SUGGESTIONS = STREET_NAMES.map(([value, hint]) => ({ value, label: value, hint }))

// Популярные почтовые домены: подсказка строится от уже введённой локальной части адреса
const EMAIL_DOMAINS = [
    { domain: "yandex.ru", hint: "Яндекс" },
    { domain: "mail.ru", hint: "Mail.ru" },
    { domain: "gmail.com", hint: "Google" },
    { domain: "ya.ru", hint: "Яндекс" },
    { domain: "list.ru", hint: "Mail.ru" },
    { domain: "bk.ru", hint: "Mail.ru" }
]

// Динамические подсказки e-mail: «anna» → anna@yandex.ru, anna@mail.ru, ...; «anna@y» → только домены на «y»
export const buildEmailSuggestions = (value = "") => {
    const text = String(value ?? "").trim()
    if (!text || /\s/.test(text)) return []

    const atIndex = text.indexOf("@")
    const localPart = atIndex === -1 ? text : text.slice(0, atIndex)
    if (!localPart) return []

    const typedDomain = atIndex === -1 ? "" : text.slice(atIndex + 1).toLowerCase()
    return EMAIL_DOMAINS
        .filter(({ domain }) => !typedDomain || domain.startsWith(typedDomain))
        .map(({ domain, hint }) => {
            const email = `${localPart}@${domain}`
            return { value: email, label: email, hint }
        })
}

// Сохранённые логины: последний успешный вход предлагается в поле «Логин» при следующем визите
const SAVED_LOGINS_KEY = "savedLogins"
const MAX_SAVED_LOGINS = 5

export const readSavedLogins = () => {
    if (typeof window === "undefined") return []
    try {
        const parsed = JSON.parse(window.localStorage.getItem(SAVED_LOGINS_KEY) || "[]")
        return Array.isArray(parsed)
            ? parsed.filter((item) => typeof item === "string" && item.trim()).slice(0, MAX_SAVED_LOGINS)
            : []
    } catch {
        return []
    }
}

export const rememberLogin = (login) => {
    const value = String(login ?? "").trim()
    if (!value || typeof window === "undefined") return []

    const next = [
        value,
        ...readSavedLogins().filter((item) => item.toLowerCase() !== value.toLowerCase())
    ].slice(0, MAX_SAVED_LOGINS)

    try {
        window.localStorage.setItem(SAVED_LOGINS_KEY, JSON.stringify(next))
    } catch {
        // localStorage может быть недоступен — просто не запоминаем логин
    }
    return next
}

// Шаблоны для подборок на главной (админка «Подборки»)
export const COLLECTION_TITLE_SUGGESTIONS = [
    { value: "Хиты продаж", label: "Хиты продаж", hint: "правило «Хиты продаж»" },
    { value: "Новинки", label: "Новинки", hint: "правило «Новинки»" },
    { value: "Скидки недели", label: "Скидки недели", hint: "правило «Скидки»" },
    { value: "Товары до 2 000 ₽", label: "Товары до 2 000 ₽", hint: "правило «До цены»" },
    { value: "Выбор покупателей", label: "Выбор покупателей", hint: "подборка" },
    { value: "Подарки и идеи", label: "Подарки и идеи", hint: "подборка" },
    { value: "Подарки близким", label: "Подарки близким", hint: "подборка" },
    { value: "Товары для дома", label: "Товары для дома", hint: "подборка" },
    { value: "Красота и уход", label: "Красота и уход", hint: "подборка" },
    { value: "Всё для спорта", label: "Всё для спорта", hint: "подборка" }
]

// Убирает из подсказок значения, которые уже заняты другими записями или совпадают с текущим вводом,
// чтобы в админке не предлагать создать подборку с уже существующим названием/подзаголовком/бейджем.
export const filterUnusedSuggestions = (suggestions = [], existingValues = [], currentValue = "") => {
    const normalize = (value) => String(value ?? "").trim().toLowerCase().replace(/ё/g, "е")
    const existing = new Set((Array.isArray(existingValues) ? existingValues : []).map(normalize).filter(Boolean))
    const current = normalize(currentValue)

    return (Array.isArray(suggestions) ? suggestions : []).filter((item) => {
        const value = normalize(typeof item === "string" ? item : item?.value)
        if (!value) return false
        if (current && value === current) return false
        return !existing.has(value)
    })
}

export const COLLECTION_SUBTITLE_SUGGESTIONS = [
    "То, что покупают чаще всего",
    "Свежие поступления в каталоге",
    "Лучшие предложения с максимальной выгодой",
    "Приятные покупки без больших затрат",
    "Самое популярное у наших покупателей",
    "Товары, которые выбирают для дома и себя"
]

export const COLLECTION_BADGE_SUGGESTIONS = [
    "Хит",
    "Новинка",
    "Выгодно",
    "Скидка",
    "Выбор покупателей",
    "Только сегодня"
]

// Темы писем о заказах (админка «Письма»)
export const EMAIL_SUBJECT_SUGGESTIONS = [
    { value: "Заказ №{{order_id}} оформлен", label: "Заказ №{{order_id}} оформлен", hint: "после оформления" },
    { value: "Заказ №{{order_id}} передан в доставку", label: "Заказ №{{order_id}} передан в доставку", hint: "статус «В обработке»" },
    { value: "Заказ №{{order_id}} выполнен", label: "Заказ №{{order_id}} выполнен", hint: "статус «Выполнен»" },
    { value: "Заказ №{{order_id}} отменён", label: "Заказ №{{order_id}} отменён", hint: "статус «Отменён»" },
    { value: "Ваш заказ №{{order_id}} на сайте «Витрина»", label: "Ваш заказ №{{order_id}} на сайте «Витрина»", hint: "универсальная тема" }
]

// Шаблоны кодов промокодов (админка «Промокоды»)
export const PROMO_CODE_SUGGESTIONS = [
    { value: "SALE10", label: "SALE10", hint: "скидка 10%" },
    { value: "SALE15", label: "SALE15", hint: "скидка 15%" },
    { value: "SALE20", label: "SALE20", hint: "скидка 20%" },
    { value: "HIT20", label: "HIT20", hint: "хит продаж, скидка 20%" },
    { value: "WELCOME10", label: "WELCOME10", hint: "приветственная скидка 10%" },
    { value: "SPRING15", label: "SPRING15", hint: "сезонная скидка 15%" }
]
