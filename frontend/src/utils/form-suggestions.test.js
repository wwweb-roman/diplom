import { describe, it, expect, beforeEach } from "vitest"
import {
    NAME_SUGGESTIONS,
    STREET_SUGGESTIONS,
    COLLECTION_TITLE_SUGGESTIONS,
    COLLECTION_SUBTITLE_SUGGESTIONS,
    COLLECTION_BADGE_SUGGESTIONS,
    EMAIL_SUBJECT_SUGGESTIONS,
    PROMO_CODE_SUGGESTIONS,
    filterUnusedSuggestions,
    buildEmailSuggestions,
    readSavedLogins,
    rememberLogin
} from "./form-suggestions"

describe("form suggestions dictionaries", () => {
    it("contains unique, non-empty values for every field dictionary", () => {
        expect(NAME_SUGGESTIONS.length).toBeGreaterThan(40)
        expect(NAME_SUGGESTIONS).toContain("Анна")
        expect(NAME_SUGGESTIONS).toContain("Александр")
        expect(new Set(NAME_SUGGESTIONS).size).toBe(NAME_SUGGESTIONS.length)

        const streets = STREET_SUGGESTIONS.map((item) => item.value)
        expect(streets).toContain("ул. Тверская")
        expect(new Set(streets).size).toBe(streets.length)
        expect(STREET_SUGGESTIONS.find((item) => item.value === "Невский пр-т").hint).toBe("проспект")

        const lists = [
            COLLECTION_TITLE_SUGGESTIONS,
            COLLECTION_SUBTITLE_SUGGESTIONS,
            COLLECTION_BADGE_SUGGESTIONS,
            EMAIL_SUBJECT_SUGGESTIONS,
            PROMO_CODE_SUGGESTIONS
        ]
        for (const list of lists) {
            expect(list.length).toBeGreaterThanOrEqual(5)
            const values = list.map((item) => (typeof item === "string" ? item : item.value))
            expect(new Set(values).size).toBe(values.length)
            expect(values.every((value) => typeof value === "string" && value.trim().length > 0)).toBe(true)
        }
    })

    it("filters out suggestions already used by other collections and the current value", () => {
        const existing = ["Хиты продаж", " выбор покупателей ", "Товары до 2 000 ₽"]
        const filtered = filterUnusedSuggestions(COLLECTION_TITLE_SUGGESTIONS, existing, "Новинки")

        const values = filtered.map((item) => item.value)
        expect(values).not.toContain("Хиты продаж")
        expect(values).not.toContain("Выбор покупателей")
        expect(values).not.toContain("Товары до 2 000 ₽")
        expect(values).not.toContain("Новинки")
        expect(values).toContain("Подарки и идеи")
        expect(values).toContain("Подарки близким")

        expect(filterUnusedSuggestions(["Хит", "Новинка"], [], "")).toEqual(["Хит", "Новинка"])
        expect(filterUnusedSuggestions(null, ["x"], "x")).toEqual([])
    })

    it("builds e-mail suggestions from the typed local part and domain", () => {
        const local = buildEmailSuggestions("anna")
        expect(local).toHaveLength(6)
        expect(local.map((item) => item.value)).toContain("anna@yandex.ru")
        expect(local.find((item) => item.value === "anna@gmail.com").hint).toBe("Google")

        expect(buildEmailSuggestions("anna@y").map((item) => item.value)).toEqual([
            "anna@yandex.ru",
            "anna@ya.ru"
        ])
        expect(buildEmailSuggestions("anna@ya").map((item) => item.value)).toEqual([
            "anna@yandex.ru",
            "anna@ya.ru"
        ])
        expect(buildEmailSuggestions("anna@unknown")).toEqual([])
        expect(buildEmailSuggestions("")).toEqual([])
        expect(buildEmailSuggestions("   ")).toEqual([])
        expect(buildEmailSuggestions("@yandex.ru")).toEqual([])
        expect(buildEmailSuggestions("anna smith")).toEqual([])
    })
})

describe("saved logins history", () => {
    beforeEach(() => {
        localStorage.clear()
    })

    it("remembers the last logins without duplicates and keeps at most five", () => {
        expect(readSavedLogins()).toEqual([])

        rememberLogin("demo")
        rememberLogin("anna")
        expect(readSavedLogins()).toEqual(["anna", "demo"])

        rememberLogin("DEMO")
        expect(readSavedLogins()).toEqual(["DEMO", "anna"])

        for (const login of ["user1", "user2", "user3", "user4"]) rememberLogin(login)
        expect(readSavedLogins()).toEqual(["user4", "user3", "user2", "user1", "DEMO"])
    })

    it("ignores empty logins and broken storage values", () => {
        rememberLogin("")
        rememberLogin("   ")
        expect(readSavedLogins()).toEqual([])

        localStorage.setItem("savedLogins", "{broken")
        expect(readSavedLogins()).toEqual([])
    })
})
