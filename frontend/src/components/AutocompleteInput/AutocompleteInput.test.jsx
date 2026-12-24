import { describe, it, expect, vi } from "vitest"
import { useState } from "react"
import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import {
    AutocompleteInput,
    filterAutocompleteOptions,
    normalizeAutocompleteText
} from "./AutocompleteInput"
import { CITY_SUGGESTIONS } from "../../utils"

const CITIES = ["Москва", "Санкт-Петербург", "Казань", "Нижний Новгород", "Новосибирск", "Королёв", "Ростов-на-Дону"]

const ControlledField = ({ initialValue = "", onSubmit = vi.fn(), ...props }) => {
    const [value, setValue] = useState(initialValue)
    return (
        <form onSubmit={(event) => { event.preventDefault(); onSubmit(value) }}>
            <label htmlFor="city">Город</label>
            <AutocompleteInput
                id="city"
                value={value}
                onChange={(event) => setValue(event.target.value)}
                suggestions={CITIES}
                listboxLabel="Города"
                {...props}
            />
            <button type="submit">Отправить</button>
        </form>
    )
}

describe("AutocompleteInput: filtering helpers", () => {
    it("normalizes case, «ё» and extra spaces", () => {
        expect(normalizeAutocompleteText("  Королёв  ")).toBe("королев")
        expect(normalizeAutocompleteText("НИЖНИЙ   Новгород")).toBe("нижний   новгород")
    })

    it("filters case-insensitively, matches all words and puts prefix matches first", () => {
        const byToken = filterAutocompleteOptions(CITY_SUGGESTIONS, "ниж нов")
        expect(byToken.map((option) => option.value)).toEqual(["Нижний Новгород"])

        const byYo = filterAutocompleteOptions(CITY_SUGGESTIONS, "королев")
        expect(byYo[0].value).toBe("Королёв")

        const prefixFirst = filterAutocompleteOptions(CITY_SUGGESTIONS, "нов")
        const values = prefixFirst.map((option) => option.value)
        expect(values).toEqual([
            "Новокузнецк",
            "Новороссийск",
            "Новосибирск",
            "Новый Уренгой",
            "Великий Новгород",
            "Иваново"
        ])
        expect(filterAutocompleteOptions(CITY_SUGGESTIONS, "нов", 2).map((option) => option.value))
            .toEqual(["Новокузнецк", "Новороссийск"])
    })

    it("limits results, accepts objects with hints and removes duplicates", () => {
        const options = [
            { value: "msk", label: "Москва", hint: "столица" },
            { value: "msk", label: "Москва", hint: "столица" },
            "Москва",
            { value: "spb", label: "Санкт-Петербург", hint: "на Неве" }
        ]

        const limited = filterAutocompleteOptions(options, "моск", 1)
        expect(limited).toEqual([{ value: "msk", label: "Москва", hint: "столица" }])

        const byHint = filterAutocompleteOptions(options, "неве")
        expect(byHint).toEqual([{ value: "spb", label: "Санкт-Петербург", hint: "на Неве" }])
        expect(filterAutocompleteOptions(options, "")).toEqual([])
    })

    it("can return all normalized options for empty query when allowEmpty is enabled", () => {
        const options = ["demo", "anna", "demo", { value: "ivan", label: "Иван" }]
        expect(filterAutocompleteOptions(options, "", 2, true)).toEqual([
            { value: "demo", label: "demo", hint: "" },
            { value: "anna", label: "anna", hint: "" }
        ])
        expect(filterAutocompleteOptions(options, "", 10, true)).toHaveLength(3)
    })
})

describe("AutocompleteInput: dropdown and keyboard", () => {
    it("shows suggestions while typing and selects an option with the mouse", async () => {
        const user = userEvent.setup()
        const { container } = render(<ControlledField placeholder="Начните вводить" />)

        const input = screen.getByRole("combobox", { name: "Город" })
        expect(input).toHaveAttribute("aria-expanded", "false")
        expect(screen.queryByRole("listbox")).not.toBeInTheDocument()

        await user.type(input, "нов")

        const listbox = screen.getByRole("listbox", { name: "Города" })
        expect(input).toHaveAttribute("aria-expanded", "true")
        expect(input).toHaveAttribute("aria-controls", listbox.id)
        const options = within(listbox).getAllByRole("option")
        expect(options.map((option) => option.textContent)).toEqual([
            "Новосибирск",
            "Нижний Новгород"
        ])

        await user.click(within(listbox).getByRole("option", { name: "Новосибирск" }))

        expect(input).toHaveValue("Новосибирск")
        expect(screen.queryByRole("listbox")).not.toBeInTheDocument()
        expect(container.querySelector(".autocomplete-option")).toBeNull()

        // Точное совпадение не открывает список повторно
        await user.click(input)
        expect(screen.queryByRole("listbox")).not.toBeInTheDocument()
    })

    it("navigates suggestions with arrows, selects with Enter and closes with Escape", async () => {
        const user = userEvent.setup()
        const onSubmit = vi.fn()
        render(<ControlledField onSubmit={onSubmit} />)

        const input = screen.getByRole("combobox", { name: "Город" })
        await user.type(input, "нов")

        await user.keyboard("{ArrowDown}")
        expect(input).toHaveAttribute("aria-activedescendant", `${input.id}-listbox-option-0`)
        expect(screen.getAllByRole("option")[0]).toHaveAttribute("aria-selected", "true")

        await user.keyboard("{ArrowDown}")
        expect(screen.getAllByRole("option")[1]).toHaveAttribute("aria-selected", "true")

        await user.keyboard("{ArrowUp}{ArrowUp}")
        expect(screen.getAllByRole("option")[1]).toHaveAttribute("aria-selected", "true")

        await user.keyboard("{Escape}")
        expect(screen.queryByRole("listbox")).not.toBeInTheDocument()
        expect(input).toHaveValue("нов")

        await user.clear(input)
        await user.type(input, "нов")
        await user.keyboard("{ArrowDown}{ArrowDown}{Enter}")

        expect(input).toHaveValue("Нижний Новгород")
        expect(screen.queryByRole("listbox")).not.toBeInTheDocument()
        expect(onSubmit).not.toHaveBeenCalled()
    })

    it("selects the first matching suggestion with Enter without submitting the form", async () => {
        const user = userEvent.setup()
        const onSubmit = vi.fn()
        render(<ControlledField onSubmit={onSubmit} />)

        const input = screen.getByRole("combobox", { name: "Город" })
        await user.type(input, "каз")
        expect(screen.getByRole("option", { name: "Казань" })).toBeInTheDocument()

        await user.keyboard("{Enter}")

        expect(input).toHaveValue("Казань")
        expect(onSubmit).not.toHaveBeenCalled()
        expect(screen.queryByRole("listbox")).not.toBeInTheDocument()
    })

    it("closes the dropdown on outside click and on Tab", async () => {
        const user = userEvent.setup()
        render(
            <div>
                <ControlledField />
                <button type="button">Снаружи</button>
            </div>
        )

        const input = screen.getByRole("combobox", { name: "Город" })
        await user.type(input, "мос")
        expect(screen.getByRole("listbox")).toBeInTheDocument()

        await user.click(screen.getByRole("button", { name: "Снаружи" }))
        expect(screen.queryByRole("listbox")).not.toBeInTheDocument()
        expect(input).toHaveValue("мос")

        await user.click(input)
        expect(screen.getByRole("listbox")).toBeInTheDocument()
        await user.keyboard("{Tab}")
        expect(screen.queryByRole("listbox")).not.toBeInTheDocument()
    })

    it("keeps free-form input, shows the empty message and lets Enter submit the form", async () => {
        const user = userEvent.setup()
        const onSubmit = vi.fn()
        render(
            <ControlledField
                onSubmit={onSubmit}
                emptyMessage="Такого города нет — можно ввести свой"
            />
        )

        const input = screen.getByRole("combobox", { name: "Город" })
        await user.type(input, "Мухосранск")

        expect(screen.queryByRole("listbox")).not.toBeInTheDocument()
        expect(screen.getByRole("status")).toHaveTextContent("Такого города нет — можно ввести свой")
        expect(input).toHaveValue("Мухосранск")

        await user.keyboard("{Enter}")

        expect(screen.queryByRole("status")).not.toBeInTheDocument()
        expect(onSubmit).toHaveBeenCalledWith("Мухосранск")
    })

    it("supports object options with a hint and an icon", async () => {
        const user = userEvent.setup()
        const options = [
            { value: "Москва", label: "Москва", hint: "Московская область" },
            { value: "Тверь", label: "Тверь", hint: "Тверская область" }
        ]

        const Wrapper = () => {
            const [value, setValue] = useState("")
            return (
                <AutocompleteInput
                    aria-label="Город"
                    value={value}
                    onChange={(event) => setValue(event.target.value)}
                    suggestions={options}
                    icon={<svg data-testid="pin" />}
                />
            )
        }
        render(<Wrapper />)

        const input = screen.getByRole("combobox", { name: "Город" })
        await user.type(input, "моск")

        const option = screen.getByRole("option", { name: "Москва, Московская область" })
        expect(option).toHaveAccessibleName("Москва, Московская область")
        expect(option).toHaveTextContent("Москва")
        expect(option).toHaveTextContent("Московская область")
        expect(within(option).getByTestId("pin")).toBeInTheDocument()

        await user.click(option)
        expect(input).toHaveValue("Москва")
    })

    it("shows saved options on focus when minChars is 0 and filters them while typing", async () => {
        const user = userEvent.setup()
        render(<ControlledField suggestions={["demo", "anna", "admin"]} minChars={0} listboxLabel="Сохранённые логины" />)

        const input = screen.getByRole("combobox", { name: "Город" })
        await user.click(input)

        const listbox = screen.getByRole("listbox", { name: "Сохранённые логины" })
        expect(within(listbox).getAllByRole("option").map((option) => option.textContent)).toEqual([
            "demo",
            "anna",
            "admin"
        ])

        await user.keyboard("{ArrowDown}{ArrowDown}{Enter}")
        expect(input).toHaveValue("anna")

        await user.clear(input)
        await user.type(input, "ad")
        expect(within(screen.getByRole("listbox", { name: "Сохранённые логины" })).getAllByRole("option")).toHaveLength(1)
        expect(screen.getByRole("option", { name: "admin" })).toBeInTheDocument()
    })

    it("accepts a function for dynamic suggestions based on the current query", async () => {
        const user = userEvent.setup()
        const suggestions = vi.fn((query) => (
            query ? [`${query}@yandex.ru`, `${query}@mail.ru`] : []
        ))
        render(<ControlledField suggestions={suggestions} listboxLabel="Домены e-mail" />)

        const input = screen.getByRole("combobox", { name: "Город" })
        await user.type(input, "ann")

        expect(suggestions).toHaveBeenLastCalledWith("ann")
        expect(screen.getByRole("option", { name: "ann@yandex.ru" })).toBeInTheDocument()
        expect(screen.getByRole("option", { name: "ann@mail.ru" })).toBeInTheDocument()

        await user.click(screen.getByRole("option", { name: "ann@yandex.ru" }))
        expect(input).toHaveValue("ann@yandex.ru")
        expect(screen.queryByRole("listbox")).not.toBeInTheDocument()
    })

    it("does not open the list for empty or too short queries", async () => {
        const user = userEvent.setup()
        render(<ControlledField minChars={2} />)

        const input = screen.getByRole("combobox", { name: "Город" })
        await user.click(input)
        expect(screen.queryByRole("listbox")).not.toBeInTheDocument()

        await user.type(input, "м")
        expect(screen.queryByRole("listbox")).not.toBeInTheDocument()

        await user.type(input, "о")
        expect(screen.getByRole("option", { name: "Москва" })).toBeInTheDocument()
    })
})
