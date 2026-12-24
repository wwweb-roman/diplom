import { describe, it, expect, afterEach } from "vitest"
import { render, screen } from "@testing-library/react"
import { Footer } from "./Footer"
import { getAndroidApkUrl } from "../../api"

afterEach(() => {
    delete window.Capacitor
})

describe("Footer: Android app install offer", () => {
    it("renders the Android app card with icon and APK download link", () => {
        const { container } = render(<Footer />)

        expect(screen.getByRole("contentinfo")).toBeInTheDocument()
        expect(screen.getByText("Приложение для Android")).toBeInTheDocument()
        expect(screen.getByText(/APK · Android 6\.0\+/)).toBeInTheDocument()
        expect(screen.getByText(/© 2026 «Витрина со вкусом»/)).toBeInTheDocument()

        const link = screen.getByRole("link", { name: /Скачать для Android/ })
        expect(link).toHaveAttribute("href", getAndroidApkUrl())
        expect(link.getAttribute("href")).toMatch(/\/downloads\/vitrina-android\.apk$/)
        expect(link).toHaveAttribute("download", "vitrina-android.apk")
        expect(link).toHaveTextContent("Скачать для")
        expect(link).toHaveTextContent("Android")

        const card = container.querySelector(".app-card")
        expect(card.querySelector(".app-icon svg")).toBeInTheDocument()
        expect(link.querySelector("svg")).toBeInTheDocument()
    })

    it("shows the installed state instead of the download button inside the native app", () => {
        window.Capacitor = { isNativePlatform: () => true }
        render(<Footer />)

        expect(screen.getByText("Приложение установлено")).toBeInTheDocument()
        expect(screen.getByText(/в мобильном приложении для Android/)).toBeInTheDocument()
        expect(screen.queryByRole("link", { name: /Скачать для Android/ })).not.toBeInTheDocument()
    })
})
