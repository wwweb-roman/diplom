import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { postProductReview } from "./post-product-review"
import { putProductReview } from "./put-product-review"

const okResponse = { error: null, data: { reviews: [], count: 0, average: 0 } }

describe("review API: JSON and multipart requests", () => {
    beforeEach(() => {
        vi.stubGlobal("fetch", vi.fn(async () => ({
            status: 200,
            json: async () => okResponse
        })))
    })

    afterEach(() => {
        vi.unstubAllGlobals()
    })

    const lastCall = () => {
        const [url, options] = globalThis.fetch.mock.calls[0]
        return { url: new URL(url), options }
    }

    it("creates a review with JSON when there are no photos", async () => {
        await postProductReview(3, { rating: 5, text: "Отлично" })

        const { url, options } = lastCall()
        expect(url.pathname).toBe("/product/3/reviews")
        expect(options.method).toBe("POST")
        expect(options.credentials).toBe("include")
        expect(options.headers).toEqual({ "Content-Type": "application/json" })
        expect(JSON.parse(options.body)).toEqual({ rating: 5, text: "Отлично" })
    })

    it("creates a review with FormData when photos are attached", async () => {
        const photo = new File([new Uint8Array([1, 2, 3])], "photo.png", { type: "image/png" })
        await postProductReview(3, { rating: 4, text: "С фото" }, [photo])

        const { url, options } = lastCall()
        expect(url.pathname).toBe("/product/3/reviews")
        expect(options.method).toBe("POST")
        expect(options.headers).toBeUndefined()
        expect(options.body).toBeInstanceOf(FormData)
        expect(options.body.get("rating")).toBe("4")
        expect(options.body.get("text")).toBe("С фото")
        expect(options.body.getAll("photos")).toHaveLength(1)
        expect(options.body.get("photos").name).toBe("photo.png")
    })

    it("updates a review with JSON when photos are not touched", async () => {
        await putProductReview(3, { rating: 4, text: "Новый текст" })

        const { url, options } = lastCall()
        expect(url.pathname).toBe("/product/3/reviews")
        expect(options.method).toBe("PUT")
        expect(options.headers).toEqual({ "Content-Type": "application/json" })
        expect(JSON.parse(options.body)).toEqual({ rating: 4, text: "Новый текст" })
    })

    it("updates a review via FormData when keeping/removing saved photos or adding new ones", async () => {
        const photo = new File([new Uint8Array([4, 5, 6])], "new.webp", { type: "image/webp" })
        await putProductReview(
            3,
            { rating: 5, text: "Обновлено", keep_photos: ["/uploads/reviews/old.jpg"] },
            [photo]
        )

        const { url, options } = lastCall()
        expect(url.pathname).toBe("/product/3/reviews")
        expect(options.method).toBe("PUT")
        expect(options.headers).toBeUndefined()
        expect(options.body).toBeInstanceOf(FormData)
        expect(options.body.get("rating")).toBe("5")
        expect(options.body.get("text")).toBe("Обновлено")
        expect(JSON.parse(options.body.get("keep_photos"))).toEqual(["/uploads/reviews/old.jpg"])
        expect(options.body.getAll("photos")).toHaveLength(1)

        // Удаление всех сохранённых фото без новых файлов — тоже FormData
        globalThis.fetch.mockClear()
        await putProductReview(3, { rating: 5, text: "Без фото", keep_photos: [] })
        const cleared = lastCall()
        expect(cleared.options.body).toBeInstanceOf(FormData)
        expect(JSON.parse(cleared.options.body.get("keep_photos"))).toEqual([])
        expect(cleared.options.body.getAll("photos")).toHaveLength(0)
    })
})
