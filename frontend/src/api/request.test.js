import { describe, it, expect } from "vitest"
import { getDefaultApiUrl } from "./request"

describe("getDefaultApiUrl", () => {
    it("uses the same hostname as the page on port 3000", () => {
        expect(getDefaultApiUrl({ protocol: "http:", hostname: "localhost" })).toBe("http://localhost:3000")
        expect(getDefaultApiUrl({ protocol: "http:", hostname: "192.168.1.101" })).toBe("http://192.168.1.101:3000")
        expect(getDefaultApiUrl({ protocol: "https:", hostname: "shop.example.com" })).toBe("https://shop.example.com:3000")
    })

    it("falls back to localhost without a browser location", () => {
        expect(getDefaultApiUrl(null)).toBe("http://localhost:3000")
        expect(getDefaultApiUrl({})).toBe("http://localhost:3000")
    })
})
