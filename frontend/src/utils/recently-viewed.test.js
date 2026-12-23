import { describe, it, expect, beforeEach } from "vitest"
import {
    RECENTLY_VIEWED_KEY,
    MAX_RECENTLY_VIEWED,
    clearRecentlyViewed,
    getRecentlyViewedSnapshot,
    parseRecentlyViewed,
    readRecentlyViewed,
    saveRecentlyViewedProduct
} from "./recently-viewed"

const makeProduct = (id, overrides = {}) => ({
    _id: id,
    title: `Товар ${id}`,
    price: 1000 * id,
    image_url: `/products/${id}.svg`,
    count: 5,
    discount: 10,
    rating_average: 4.5,
    rating_count: 2,
    badges: ["hit"],
    category: { _id: 1, title: "electronics", name: "Электроника" },
    description: "Большое описание, которое не нужно хранить",
    specs: [{ name: "Цвет", value: "чёрный" }],
    ...overrides
})

describe("recently viewed storage", () => {
    beforeEach(() => {
        localStorage.clear()
    })

    it("stores a compact snapshot and puts the newest product first", () => {
        saveRecentlyViewedProduct(makeProduct(1))
        saveRecentlyViewedProduct(makeProduct(2, { badges: undefined, discount: undefined }))

        const items = readRecentlyViewed()
        expect(items.map((item) => item._id)).toEqual([2, 1])

        const newest = items[0]
        expect(newest).toEqual({
            _id: 2,
            title: "Товар 2",
            price: 2000,
            image_url: "/products/2.svg",
            count: 5,
            discount: 0,
            rating_average: 4.5,
            rating_count: 2,
            badges: [],
            category: { _id: 1, title: "electronics", name: "Электроника" }
        })
        expect(newest.description).toBeUndefined()
        expect(newest.specs).toBeUndefined()
        expect(JSON.parse(localStorage.getItem(RECENTLY_VIEWED_KEY))).toHaveLength(2)
    })

    it("moves a revisited product to the front without duplicates", () => {
        saveRecentlyViewedProduct(makeProduct(1))
        saveRecentlyViewedProduct(makeProduct(2))
        saveRecentlyViewedProduct(makeProduct(3))
        saveRecentlyViewedProduct(makeProduct(1))

        expect(readRecentlyViewed().map((item) => item._id)).toEqual([1, 3, 2])
    })

    it("keeps at most eight products", () => {
        for (let id = 1; id <= 10; id += 1) {
            saveRecentlyViewedProduct(makeProduct(id))
        }

        const items = readRecentlyViewed()
        expect(items).toHaveLength(MAX_RECENTLY_VIEWED)
        expect(items.map((item) => item._id)).toEqual([10, 9, 8, 7, 6, 5, 4, 3])
    })

    it("tolerates broken or unexpected storage content", () => {
        localStorage.setItem(RECENTLY_VIEWED_KEY, "{not-json")
        expect(readRecentlyViewed()).toEqual([])
        expect(getRecentlyViewedSnapshot()).toBe("{not-json")

        expect(parseRecentlyViewed('{"a":1}')).toEqual([])
        expect(parseRecentlyViewed('[null, {"_id": 1}, {"_id": 2, "title": "Ок"}]')).toEqual([
            { _id: 2, title: "Ок" }
        ])
    })

    it("ignores invalid products and clears history", () => {
        saveRecentlyViewedProduct(makeProduct(1))
        expect(saveRecentlyViewedProduct(null)).toHaveLength(1)
        expect(saveRecentlyViewedProduct({ title: "Без id" })).toHaveLength(1)
        expect(readRecentlyViewed()).toHaveLength(1)

        clearRecentlyViewed()
        expect(readRecentlyViewed()).toEqual([])
        expect(localStorage.getItem(RECENTLY_VIEWED_KEY)).toBeNull()
    })
})
