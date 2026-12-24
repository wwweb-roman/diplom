import styled from "styled-components"
import { forwardRef, useEffect, useId, useImperativeHandle, useMemo, useRef, useState } from "react"
import { Controller } from "react-hook-form"

// Нормализация для поиска подсказок: регистр, «ё» → «е», лишние пробелы
export const normalizeAutocompleteText = (value) => String(value ?? "").toLowerCase().replace(/ё/g, "е").trim()

// Приводит элементы-строки и объекты { value, label, hint } к единому виду, убирает дубли
const normalizeOptions = (options = []) => {
    if (!Array.isArray(options)) return []
    const result = []
    const seen = new Set()

    for (const item of options) {
        let option = null
        if (typeof item === "string") {
            const label = item.trim()
            if (label) option = { value: label, label, hint: "" }
        } else if (item && typeof item === "object") {
            const value = String(item.value ?? item.label ?? "").trim()
            const label = String(item.label ?? value).trim()
            if (value && label) option = { value, label, hint: String(item.hint ?? "").trim() }
        }
        if (!option) continue

        const key = `${normalizeAutocompleteText(option.value)}|${normalizeAutocompleteText(option.label)}`
        if (seen.has(key)) continue
        seen.add(key)
        result.push(option)
    }

    return result
}

// Фильтрует подсказки по всем словам запроса (например, «ниж нов» → «Нижний Новгород») и сортирует совпадения с начала.
// allowEmpty нужен для полей, где список показывается сразу при фокусе на пустом поле (например, сохранённые логины).
export const filterAutocompleteOptions = (options = [], query = "", limit = 6, allowEmpty = false) => {
    const normalizedQuery = normalizeAutocompleteText(query)
    const safeLimit = Math.max(1, Number(limit) || 6)
    if (!normalizedQuery) {
        return allowEmpty ? normalizeOptions(options).slice(0, safeLimit) : []
    }

    const tokens = normalizedQuery.split(/\s+/).filter(Boolean)
    const matched = normalizeOptions(options).filter((option) => {
        const haystack = normalizeAutocompleteText(`${option.label} ${option.value} ${option.hint}`)
        return tokens.every((token) => haystack.includes(token))
    })

    matched.sort((a, b) => {
        const aStarts = normalizeAutocompleteText(a.label).startsWith(normalizedQuery)
        const bStarts = normalizeAutocompleteText(b.label).startsWith(normalizedQuery)
        if (aStarts !== bStarts) return aStarts ? -1 : 1
        return a.label.localeCompare(b.label, "ru")
    })

    return matched.slice(0, safeLimit)
}

// Переиспользуемое поле ввода с выпадающим списком подсказок.
// Работает как обычный input (value + onChange(event)), совместимо с react-hook-form и forwardRef.
const AutocompleteInputComponent = forwardRef(({
    id,
    value = "",
    onChange,
    onBlur,
    onFocus,
    onKeyDown,
    suggestions = [],
    minChars = 1,
    maxSuggestions = 6,
    emptyMessage = "",
    listboxLabel = "Подсказки",
    icon = null,
    type = "text",
    autoComplete = "off",
    disabled = false,
    className = "",
    inputClassName = "",
    ...rest
}, ref) => {
    const reactId = useId().replace(/:/g, "")
    const inputId = id || `autocomplete-${reactId}`
    const listboxId = `${inputId}-listbox`

    const containerRef = useRef(null)
    const inputRef = useRef(null)
    useImperativeHandle(ref, () => inputRef.current, [])

    const [isOpen, setIsOpen] = useState(false)
    const [activeIndex, setActiveIndex] = useState(-1)

    const query = typeof value === "string" ? value : ""
    const normalizedQuery = normalizeAutocompleteText(query)
    // suggestions может быть массивом или функцией (query) => массив — для динамических подсказок вроде e-mail-доменов
    const filteredOptions = useMemo(() => {
        const options = typeof suggestions === "function" ? suggestions(query) : suggestions
        return filterAutocompleteOptions(options, query, maxSuggestions, minChars === 0)
    }, [suggestions, query, maxSuggestions, minChars])

    const safeActiveIndex = activeIndex >= 0 && activeIndex < filteredOptions.length ? activeIndex : -1
    const hasExactMatch = filteredOptions.some((option) => (
        normalizeAutocompleteText(option.value) === normalizedQuery
        || normalizeAutocompleteText(option.label) === normalizedQuery
    ))
    const canShowList = isOpen && !disabled && normalizedQuery.length >= minChars && filteredOptions.length > 0 && !hasExactMatch
    const canShowEmpty = isOpen && !disabled && normalizedQuery.length >= minChars
        && filteredOptions.length === 0 && Boolean(emptyMessage)
    const isDropdownVisible = canShowList || canShowEmpty

    // Клик вне поля закрывает список (клик по самой подсказке происходит внутри контейнера)
    useEffect(() => {
        const handleOutsidePointer = (event) => {
            if (containerRef.current && !containerRef.current.contains(event.target)) {
                setIsOpen(false)
                setActiveIndex(-1)
            }
        }
        document.addEventListener("pointerdown", handleOutsidePointer)
        document.addEventListener("mousedown", handleOutsidePointer)
        return () => {
            document.removeEventListener("pointerdown", handleOutsidePointer)
            document.removeEventListener("mousedown", handleOutsidePointer)
        }
    }, [])

    const close = () => {
        setIsOpen(false)
        setActiveIndex(-1)
    }

    const selectOption = (option) => {
        onChange?.({ target: { value: option.value } })
        close()
        inputRef.current?.focus()
    }

    const handleChange = (event) => {
        onChange?.(event)
        setIsOpen(true)
        setActiveIndex(-1)
    }

    const handleFocus = (event) => {
        onFocus?.(event)
        if (!disabled && normalizedQuery.length >= minChars) setIsOpen(true)
    }

    const handleBlur = (event) => {
        onBlur?.(event)
    }

    const handleKeyDown = (event) => {
        onKeyDown?.(event)
        if (event.defaultPrevented) return

        if (event.key === "Escape") {
            if (isDropdownVisible) {
                event.preventDefault()
                close()
            }
            return
        }

        if (event.key === "Tab") {
            close()
            return
        }

        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            if (disabled) return
            if (!isDropdownVisible) {
                if (normalizedQuery.length >= minChars && filteredOptions.length > 0 && !hasExactMatch) {
                    event.preventDefault()
                    setIsOpen(true)
                    setActiveIndex(event.key === "ArrowDown" ? 0 : filteredOptions.length - 1)
                }
                return
            }
            if (filteredOptions.length === 0) return
            event.preventDefault()
            const step = event.key === "ArrowDown" ? 1 : -1
            setActiveIndex((previous) => {
                const current = previous >= 0 && previous < filteredOptions.length ? previous : -1
                if (current === -1) return event.key === "ArrowDown" ? 0 : filteredOptions.length - 1
                return (current + step + filteredOptions.length) % filteredOptions.length
            })
            return
        }

        if (event.key === "Enter" && isDropdownVisible) {
            // Enter при открытом списке с подсказками выбирает вариант, а не отправляет форму.
            // Если совпадений нет (свободный ввод), список просто закрывается и форма может отправиться.
            if (canShowList && filteredOptions.length > 0) {
                event.preventDefault()
                selectOption(filteredOptions[safeActiveIndex >= 0 ? safeActiveIndex : 0])
                return
            }
            close()
        }
    }

    return (
        <div className={className ? `autocomplete ${className}` : "autocomplete"} ref={containerRef}>
            <input
                {...rest}
                ref={inputRef}
                id={inputId}
                type={type}
                className={inputClassName ? `autocomplete-input ${inputClassName}` : "autocomplete-input"}
                role="combobox"
                aria-autocomplete="list"
                aria-expanded={isDropdownVisible}
                aria-controls={listboxId}
                aria-activedescendant={canShowList && safeActiveIndex >= 0 ? `${listboxId}-option-${safeActiveIndex}` : undefined}
                autoComplete={autoComplete}
                disabled={disabled}
                value={query}
                onChange={handleChange}
                onFocus={handleFocus}
                onBlur={handleBlur}
                onKeyDown={handleKeyDown}
            />

            {canShowList && (
                <ul className="autocomplete-list" id={listboxId} role="listbox" aria-label={listboxLabel}>
                    {filteredOptions.map((option, index) => (
                        <li
                            key={`${option.value}-${index}`}
                            id={`${listboxId}-option-${index}`}
                            role="option"
                            aria-label={option.hint ? `${option.label}, ${option.hint}` : option.label}
                            aria-selected={safeActiveIndex === index}
                            className={safeActiveIndex === index ? "autocomplete-option active" : "autocomplete-option"}
                            onMouseEnter={() => setActiveIndex(index)}
                            onMouseDown={(event) => event.preventDefault()}
                            onClick={() => selectOption(option)}
                        >
                            {icon && <span className="autocomplete-icon" aria-hidden="true">{icon}</span>}
                            <span className="autocomplete-text">
                                <span className="autocomplete-label">{option.label}</span>
                                {option.hint && <span className="autocomplete-hint">{option.hint}</span>}
                            </span>
                        </li>
                    ))}
                </ul>
            )}

            {canShowEmpty && (
                <div className="autocomplete-empty" role="status">{emptyMessage}</div>
            )}
        </div>
    )
})

AutocompleteInputComponent.displayName = "AutocompleteInput"

export const AutocompleteInput = styled(AutocompleteInputComponent)`
    position: relative;
    width: 100%;

    .autocomplete-input {
        width: 100%;
    }

    .autocomplete-list {
        position: absolute;
        top: calc(100% + 6px);
        left: 0;
        right: 0;
        z-index: 60;
        max-height: 280px;
        margin: 0;
        padding: 6px;
        overflow-y: auto;
        list-style: none;
        background-color: var(--surface);
        border: 1px solid var(--border);
        border-radius: 14px;
        box-shadow: var(--shadow-pop);
    }

    .autocomplete-option {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 10px 12px;
        border-radius: 10px;
        color: var(--ink);
        font-size: 14px;
        line-height: 1.35;
        cursor: pointer;
        transition: background-color 0.12s ease;
    }

    .autocomplete-option:hover,
    .autocomplete-option.active {
        background-color: var(--accent-tint);
    }

    .autocomplete-icon {
        width: 30px;
        height: 30px;
        flex-shrink: 0;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border-radius: 9px;
        background-color: var(--accent-tint);
        color: var(--accent);
        transition: background-color 0.12s ease;
    }

    .autocomplete-option:hover .autocomplete-icon,
    .autocomplete-option.active .autocomplete-icon {
        background-color: var(--surface);
    }

    .autocomplete-icon svg {
        width: 18px;
        height: 18px;
        display: block;
    }

    .autocomplete-text {
        display: flex;
        flex-direction: column;
        gap: 1px;
        min-width: 0;
    }

    .autocomplete-label {
        font-weight: 500;
        overflow-wrap: anywhere;
    }

    .autocomplete-hint {
        font-size: 12px;
        line-height: 1.3;
        color: var(--muted);
    }

    .autocomplete-empty {
        position: absolute;
        top: calc(100% + 6px);
        left: 0;
        right: 0;
        z-index: 60;
        padding: 10px 12px;
        background-color: var(--surface);
        border: 1px solid var(--border);
        border-radius: 14px;
        box-shadow: var(--shadow-card);
        color: var(--muted);
        font-size: 13px;
        line-height: 1.45;
    }
`

// Вариант для форм на react-hook-form: связывает поле с контроллером и пробрасывает остальные пропсы в input
export const FormAutocomplete = ({ control, name, suggestions, ...props }) => (
    <Controller
        control={control}
        name={name}
        render={({ field }) => (
            <AutocompleteInput {...field} {...props} suggestions={suggestions} />
        )}
    />
)
