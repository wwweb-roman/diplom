import { describe, it, expect, vi } from "vitest"
import { createRef } from "react"
import { fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { PasswordInput } from "./PasswordInput"

describe("PasswordInput", () => {
    it("toggles visibility with an accessible «Показать/Скрыть» button", async () => {
        const user = userEvent.setup()
        render(
            <div>
                <label htmlFor="pwd">Пароль</label>
                <PasswordInput id="pwd" />
            </div>
        )

        const input = screen.getByLabelText("Пароль")
        expect(input).toHaveAttribute("type", "password")
        const showButton = screen.getByRole("button", { name: "Показать пароль" })
        expect(showButton).toHaveAttribute("aria-pressed", "false")
        expect(showButton).toHaveTextContent("Показать")

        await user.type(input, "secret1")
        await user.click(showButton)

        expect(input).toHaveAttribute("type", "text")
        expect(input).toHaveValue("secret1")
        const hideButton = screen.getByRole("button", { name: "Скрыть пароль" })
        expect(hideButton).toHaveAttribute("aria-pressed", "true")
        expect(hideButton).toHaveTextContent("Скрыть")

        await user.click(hideButton)
        expect(input).toHaveAttribute("type", "password")
        expect(screen.getByRole("button", { name: "Показать пароль" })).toBeInTheDocument()
    })

    it("does not submit the surrounding form when toggling visibility", async () => {
        const user = userEvent.setup()
        const onSubmit = vi.fn((event) => event.preventDefault())
        render(
            <form onSubmit={onSubmit}>
                <PasswordInput aria-label="Пароль" />
                <button type="submit">Войти</button>
            </form>
        )

        await user.click(screen.getByRole("button", { name: "Показать пароль" }))
        expect(onSubmit).not.toHaveBeenCalled()
    })

    it("shows the Caps Lock warning on key events and hides it on blur", () => {
        render(<PasswordInput aria-label="Пароль" />)
        const input = screen.getByLabelText("Пароль")

        const event = new KeyboardEvent("keydown", { key: "A", bubbles: true, cancelable: true })
        Object.defineProperty(event, "getModifierState", {
            value: vi.fn((key) => key === "CapsLock")
        })
        fireEvent(input, event)

        expect(screen.getByRole("status")).toHaveTextContent("Caps Lock включён")

        fireEvent.blur(input)
        expect(screen.queryByRole("status")).not.toBeInTheDocument()
    })

    it("forwards ref, name and change handlers like a native input", async () => {
        const user = userEvent.setup()
        const ref = createRef()
        const onChange = vi.fn()
        const onKeyDown = vi.fn()
        render(
            <div>
                <label htmlFor="login-password">Пароль</label>
                <PasswordInput
                    id="login-password"
                    name="password"
                    ref={ref}
                    onChange={onChange}
                    onKeyDown={onKeyDown}
                    autoComplete="current-password"
                />
            </div>
        )

        const input = screen.getByLabelText("Пароль")
        expect(ref.current).toBe(input)
        expect(input).toHaveAttribute("name", "password")
        expect(input).toHaveAttribute("autocomplete", "current-password")

        await user.type(input, "ab")
        expect(onChange).toHaveBeenCalled()
        expect(onKeyDown).toHaveBeenCalled()
    })
})
