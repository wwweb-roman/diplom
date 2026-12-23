import { describe, it, expect, vi, afterEach } from "vitest"
import {
    COMPRESSION_MAX_SIDE,
    calculateTargetSize,
    compressImageFile
} from "./compress-image"

describe("compressImageFile", () => {
    afterEach(() => {
        vi.restoreAllMocks()
        vi.unstubAllGlobals()
    })

    it("calculates target dimensions without upscaling", () => {
        expect(calculateTargetSize(3200, 2400)).toEqual({ width: 1600, height: 1200 })
        expect(calculateTargetSize(1000, 3000)).toEqual({ width: 533, height: 1600 })
        expect(calculateTargetSize(800, 600)).toEqual({ width: 800, height: 600 })
        expect(calculateTargetSize(4000, 4000, 1000)).toEqual({ width: 1000, height: 1000 })
        expect(calculateTargetSize(0, 100)).toEqual({ width: 0, height: 100 })
        expect(COMPRESSION_MAX_SIDE).toBe(1600)
    })

    it("returns the original file for unsupported types or invalid input", async () => {
        const gif = new File([new Uint8Array([1, 2, 3])], "anim.gif", { type: "image/gif" })
        expect(await compressImageFile(gif)).toBe(gif)
        expect(await compressImageFile(null)).toBeNull()

        // Без поддержки createObjectURL (например, очень старый браузер) файл возвращается как есть
        vi.stubGlobal("URL", {})
        const png = new File([new Uint8Array([1, 2, 3])], "photo.png", { type: "image/png" })
        expect(await compressImageFile(png)).toBe(png)
    })

    it("resizes and re-encodes a large image into a smaller WebP/JPEG file", async () => {
        const originalBytes = new Uint8Array(5000).fill(7)
        const png = new File([originalBytes], "big-photo.png", { type: "image/png" })

        vi.stubGlobal("Image", class {
            constructor() {
                this.naturalWidth = 3200
                this.naturalHeight = 2400
                this.width = 3200
                this.height = 2400
            }
            set src(value) {
                this._src = value
                Promise.resolve().then(() => this.onload && this.onload())
            }
        })
        vi.stubGlobal("URL", {
            createObjectURL: vi.fn(() => "blob:source"),
            revokeObjectURL: vi.fn()
        })

        const drawImage = vi.fn()
        const fillRect = vi.fn()
        const canvas = {
            width: 0,
            height: 0,
            getContext: vi.fn(() => ({ fillStyle: "", fillRect, drawImage })),
            toBlob: vi.fn((callback, type) => callback(new Blob([new Uint8Array(900)], { type })))
        }
        vi.spyOn(document, "createElement").mockReturnValue(canvas)

        const compressed = await compressImageFile(png)

        expect(canvas.width).toBe(1600)
        expect(canvas.height).toBe(1200)
        expect(drawImage).toHaveBeenCalledOnce()
        expect(fillRect).not.toHaveBeenCalled()
        expect(compressed).not.toBe(png)
        expect(compressed.name).toBe("big-photo.webp")
        expect(compressed.type).toBe("image/webp")
        expect(compressed.size).toBe(900)
        expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:source")
    })

    it("fills a white background for JPEG and keeps the original if compression makes it larger", async () => {
        const jpg = new File([new Uint8Array(800).fill(1)], "small.jpg", { type: "image/jpeg" })

        vi.stubGlobal("Image", class {
            constructor() {
                this.naturalWidth = 3000
                this.naturalHeight = 2000
            }
            set src(value) {
                this._src = value
                Promise.resolve().then(() => this.onload && this.onload())
            }
        })
        vi.stubGlobal("URL", {
            createObjectURL: vi.fn(() => "blob:source"),
            revokeObjectURL: vi.fn()
        })

        const fillRect = vi.fn()
        const canvas = {
            width: 0,
            height: 0,
            getContext: vi.fn(() => ({ fillStyle: "", fillRect, drawImage: vi.fn() })),
            toBlob: vi.fn((callback, type) => callback(new Blob([new Uint8Array(2000)], { type })))
        }
        vi.spyOn(document, "createElement").mockReturnValue(canvas)

        const result = await compressImageFile(jpg)

        expect(fillRect).toHaveBeenCalledWith(0, 0, 1600, 1067)
        expect(result).toBe(jpg)
    })
})
