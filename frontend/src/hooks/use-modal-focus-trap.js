import { useEffect, useRef } from "react"

const FOCUSABLE_SELECTOR = [
    "a[href]",
    "button:not([disabled])",
    "input:not([disabled]):not([type='hidden'])",
    "select:not([disabled])",
    "textarea:not([disabled])",
    "[tabindex]:not([tabindex='-1'])"
].join(",")

// Видимые и доступные для фокуса элементы внутри модалки
const getFocusableElements = (container) => {
    if (!container) return []
    return Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR)).filter((element) => (
        element.tabIndex !== -1
        && element.getAttribute("aria-hidden") !== "true"
        && !element.closest("[hidden]")
    ))
}

// Доступность модалок: фокус остаётся внутри окна (Tab/Shift+Tab по кругу),
// Escape закрывает окно, а после закрытия фокус возвращается на элемент, открывший модалку.
// Если внутри открыт выпадающий список подсказок, он сам обрабатывает Escape через preventDefault.
export const useModalFocusTrap = (containerRef, onClose, active = true) => {
    const onCloseRef = useRef(onClose)

    // Актуальный обработчик закрытия без перезапуска ловушки фокуса на каждом рендере
    useEffect(() => {
        onCloseRef.current = onClose
    })

    useEffect(() => {
        if (!active) return undefined
        const container = containerRef.current
        if (!container) return undefined

        const previouslyFocused = document.activeElement
        const focusables = getFocusableElements(container)
        const initial = focusables[0] || container
        if (!initial.hasAttribute("tabindex") && initial === container) {
            container.setAttribute("tabindex", "-1")
        }
        initial.focus?.()

        const handleKeyDown = (event) => {
            if (event.key === "Escape") {
                if (event.defaultPrevented) return
                event.preventDefault()
                onCloseRef.current?.()
                return
            }

            if (event.key !== "Tab") return

            const items = getFocusableElements(container)
            if (items.length === 0) {
                event.preventDefault()
                container.focus?.()
                return
            }

            const first = items[0]
            const last = items[items.length - 1]
            const current = document.activeElement

            if (!container.contains(current)) {
                event.preventDefault()
                first.focus()
                return
            }
            if (event.shiftKey && current === first) {
                event.preventDefault()
                last.focus()
            } else if (!event.shiftKey && current === last) {
                event.preventDefault()
                first.focus()
            }
        }

        document.addEventListener("keydown", handleKeyDown)
        return () => {
            document.removeEventListener("keydown", handleKeyDown)
            if (previouslyFocused && typeof previouslyFocused.focus === "function" && document.contains(previouslyFocused)) {
                previouslyFocused.focus()
            }
        }
    }, [active, containerRef])
}
