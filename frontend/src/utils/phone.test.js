import { describe, it, expect } from "vitest"
import { formatPhoneInput, getPhoneDigits } from "./phone"

describe("formatPhoneInput", () => {
    it("formats a full number typed from scratch", () => {
        expect(formatPhoneInput("79001234567")).toBe("+7 900 123-45-67")
        expect(formatPhoneInput("+7 900 123-45-67")).toBe("+7 900 123-45-67")
    })

    it("understands 8, 10-digit and pasted values", () => {
        expect(formatPhoneInput("89001234567")).toBe("+7 900 123-45-67")
        expect(formatPhoneInput("8 (900) 123-45-67")).toBe("+7 900 123-45-67")
        expect(formatPhoneInput("9001234567")).toBe("+7 900 123-45-67")
        expect(formatPhoneInput("+7 (900) 123 45 67")).toBe("+7 900 123-45-67")
    })

    it("formats partially typed numbers step by step", () => {
        expect(formatPhoneInput("")).toBe("")
        expect(formatPhoneInput("8")).toBe("+7")
        expect(formatPhoneInput("9")).toBe("+7 9")
        expect(formatPhoneInput("790")).toBe("+7 90")
        expect(formatPhoneInput("7900")).toBe("+7 900")
        expect(formatPhoneInput("7900123")).toBe("+7 900 123")
        expect(formatPhoneInput("790012345")).toBe("+7 900 123-45")
    })

    it("drops extra digits and non-digit characters", () => {
        expect(formatPhoneInput("790012345679999")).toBe("+7 900 123-45-67")
        expect(formatPhoneInput("abc")).toBe("")
        expect(getPhoneDigits("+7 900 123-45-67")).toBe("79001234567")
    })
})
