import { describe, it, expect } from "vitest"
import {
    formatPrice,
    discountCalculation,
    getDiscount,
    selectPriceToBasket,
    getDeliveryCost,
    COURIER_COST,
    FREE_DELIVERY_FROM,
    DELIVERY_LABELS,
    PAYMENT_LABELS,
    PAYMENT_STATUS_LABELS
} from "./index"

const normalizeSpaces = (value) => value.replace(/\s/g, " ")

describe("formatPrice", () => {
    it("formats numbers with thousands separator and ruble sign", () => {
        expect(normalizeSpaces(formatPrice(1290))).toBe("1 290 ₽")
        expect(normalizeSpaces(formatPrice(54990))).toBe("54 990 ₽")
        expect(normalizeSpaces(formatPrice(0))).toBe("0 ₽")
    })

    it("accepts numeric strings", () => {
        expect(normalizeSpaces(formatPrice("49491"))).toBe("49 491 ₽")
    })
})

describe("discountCalculation", () => {
    it("applies discount with floor rounding", () => {
        expect(discountCalculation(54990, 10)).toBe(49491)
        expect(discountCalculation(12490, 15)).toBe(10616)
        expect(discountCalculation(9990, 25)).toBe(7492)
    })

    it("returns the full price without discount", () => {
        expect(discountCalculation(1290, 0)).toBe(1290)
        expect(discountCalculation(1290, 100)).toBe(0)
    })
})

describe("getDiscount", () => {
    it("calculates the discount percentage from prices", () => {
        expect(getDiscount(1000, 900)).toBe(10)
        expect(getDiscount(54990, 49491)).toBe(10)
        expect(getDiscount(12490, 10616)).toBe(15)
    })

    it("handles zero and full discount", () => {
        expect(getDiscount(1000, 1000)).toBe(0)
        expect(getDiscount(1000, 0)).toBe(100)
    })
})

describe("selectPriceToBasket", () => {
    it("sums base and discounted totals with quantities", () => {
        const products = [
            { product: { price: 1290, discount: 0 }, selected_count: 2 },
            { product: { price: 7490, discount: 15 }, selected_count: 1 }
        ]
        expect(selectPriceToBasket(products)).toEqual({
            priceResult: 10070,
            priceDiscountResult: 2580 + 6366
        })
    })

    it("returns zeros for an empty basket", () => {
        expect(selectPriceToBasket([])).toEqual({ priceResult: 0, priceDiscountResult: 0 })
    })
})

describe("delivery", () => {
    it("keeps the shipping constants in sync with the backend", () => {
        expect(COURIER_COST).toBe(499)
        expect(FREE_DELIVERY_FROM).toBe(10000)
        expect(DELIVERY_LABELS).toEqual({ pickup: "Самовывоз", courier: "Курьер" })
        expect(PAYMENT_LABELS).toEqual({
            online: "Онлайн-оплата картой",
            card: "Картой при получении",
            cash: "Наличными при получении"
        })
        expect(PAYMENT_STATUS_LABELS).toEqual({
            unpaid: "Не оплачен",
            pending: "Ожидает оплаты",
            paid: "Оплачен",
            refunded: "Возврат"
        })
    })

    it("pickup is always free", () => {
        expect(getDeliveryCost("pickup", 0)).toBe(0)
        expect(getDeliveryCost("pickup", 50000)).toBe(0)
    })

    it("courier costs 499 below 10000 and is free from 10000", () => {
        expect(getDeliveryCost("courier", 1290)).toBe(499)
        expect(getDeliveryCost("courier", 9999)).toBe(499)
        expect(getDeliveryCost("courier", 10000)).toBe(0)
        expect(getDeliveryCost("courier", 49491)).toBe(0)
    })

    it("unknown delivery method is free", () => {
        expect(getDeliveryCost("drone", 100)).toBe(0)
    })
})
