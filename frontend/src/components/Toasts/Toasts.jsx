import styled from "styled-components"
import { useEffect } from "react"
import { useDispatch, useSelector } from "react-redux"
import { actionRemoveToast } from "../../actions"
import { selectorToasts } from "../../selectors"

const ICONS = {
    success: "✓",
    error: "!",
    info: "i"
}

const ToastItem = ({ toast }) => {
    const dispatch = useDispatch()

    useEffect(() => {
        if (!toast.duration || toast.duration <= 0) return undefined
        const timer = setTimeout(() => dispatch(actionRemoveToast(toast.id)), toast.duration)
        return () => clearTimeout(timer)
    }, [toast.id, toast.duration, dispatch])

    return (
        <div className={`toast toast-${toast.type}`} role={toast.type === "error" ? "alert" : "status"}>
            <span className="toast-icon" aria-hidden="true">{ICONS[toast.type] || ICONS.info}</span>
            <span className="toast-message">{toast.message}</span>
            <button
                type="button"
                className="toast-close"
                onClick={() => dispatch(actionRemoveToast(toast.id))}
                aria-label="Закрыть уведомление"
            >
                ×
            </button>
        </div>
    )
}

// Контейнер глобальных тостов: стопка в правом нижнем углу, автоскрытие и закрытие крестиком
const ToastsContainer = ({ className }) => {
    const toasts = useSelector(selectorToasts)

    if (!toasts || toasts.length === 0) return null

    return (
        <div className={className} aria-live="polite" aria-label="Уведомления">
            {toasts.map((toast) => <ToastItem key={toast.id} toast={toast} />)}
        </div>
    )
}

export const Toasts = styled(ToastsContainer)`
    position: fixed;
    right: 20px;
    bottom: 20px;
    z-index: 2000;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 10px;
    width: min(380px, calc(100vw - 32px));
    pointer-events: none;

    .toast {
        width: 100%;
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 11px 12px 11px 14px;
        border-radius: 14px;
        background-color: var(--accent);
        color: #fff;
        box-shadow: var(--shadow-pop);
        pointer-events: auto;
        animation: toast-in 0.2s ease;
    }

    .toast-error {
        background-color: var(--danger);
    }

    .toast-info {
        background-color: #16211d;
    }

    .toast-icon {
        width: 26px;
        height: 26px;
        flex-shrink: 0;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border-radius: 50%;
        background-color: rgba(255, 255, 255, 0.18);
        font-size: 13px;
        font-weight: 700;
        line-height: 1;
    }

    .toast-message {
        flex: 1;
        font-size: 14px;
        font-weight: 500;
        line-height: 1.4;
        overflow-wrap: anywhere;
    }

    .toast-close {
        width: 26px;
        height: 26px;
        flex-shrink: 0;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border-radius: 50%;
        color: rgba(255, 255, 255, 0.75);
        font-size: 20px;
        line-height: 1;
        cursor: pointer;
        transition: background-color 0.15s ease, color 0.15s ease;
    }

    .toast-close:hover {
        background-color: rgba(255, 255, 255, 0.16);
        color: #fff;
    }

    @keyframes toast-in {
        from {
            opacity: 0;
            transform: translateY(8px) scale(0.98);
        }
        to {
            opacity: 1;
            transform: translateY(0) scale(1);
        }
    }

    @media (max-width: 640px) {
        right: 12px;
        bottom: 12px;
        left: 12px;
        width: auto;
        align-items: stretch;
        gap: 8px;
    }
`
