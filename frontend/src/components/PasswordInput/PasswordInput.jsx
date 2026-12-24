import styled from "styled-components"
import { forwardRef, useState } from "react"

// Поле пароля с кнопкой «Показать/Скрыть» и предупреждением о включённом Caps Lock.
// Совместимо с register() из react-hook-form: ref, name, onChange и onBlur пробрасываются в input.
const PasswordInputBase = forwardRef(({
    id,
    className = "",
    onBlur,
    onKeyDown,
    onKeyUp,
    disabled = false,
    ...rest
}, ref) => {
    const [isVisible, setIsVisible] = useState(false)
    const [capsLock, setCapsLock] = useState(false)

    const syncCapsLock = (event) => {
        const pressed = typeof event.getModifierState === "function" && event.getModifierState("CapsLock")
        setCapsLock(Boolean(pressed))
    }

    return (
        <div className={className ? `password-control ${className}` : "password-control"}>
            <div className="password-input-wrap">
                <input
                    {...rest}
                    ref={ref}
                    id={id}
                    type={isVisible ? "text" : "password"}
                    className="password-input"
                    disabled={disabled}
                    onKeyDown={(event) => {
                        onKeyDown?.(event)
                        syncCapsLock(event)
                    }}
                    onKeyUp={(event) => {
                        onKeyUp?.(event)
                        syncCapsLock(event)
                    }}
                    onBlur={(event) => {
                        onBlur?.(event)
                        setCapsLock(false)
                    }}
                />
                <button
                    type="button"
                    className="password-toggle"
                    aria-label={isVisible ? "Скрыть пароль" : "Показать пароль"}
                    aria-pressed={isVisible}
                    disabled={disabled}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => setIsVisible((value) => !value)}
                >
                    {isVisible ? "Скрыть" : "Показать"}
                </button>
            </div>
            {capsLock && (
                <p className="password-caps" role="status">Caps Lock включён</p>
            )}
        </div>
    )
})

PasswordInputBase.displayName = "PasswordInput"

export const PasswordInput = styled(PasswordInputBase)`
    display: flex;
    flex-direction: column;
    gap: 6px;
    width: 100%;
    min-width: 0;

    .password-input-wrap {
        position: relative;
        display: flex;
        align-items: center;
        width: 100%;
        min-width: 0;
    }

    .password-input {
        width: 100%;
        min-width: 0;
        padding-right: 86px;
    }

    .password-toggle {
        position: absolute;
        right: 6px;
        top: 50%;
        transform: translateY(-50%);
        height: calc(100% - 12px);
        min-height: 26px;
        padding: 0 9px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border: 0;
        border-radius: 8px;
        background-color: transparent;
        color: var(--accent);
        font-family: inherit;
        font-size: 12px;
        font-weight: 600;
        line-height: 1;
        letter-spacing: 0;
        text-transform: none;
        cursor: pointer;
        transition: background-color 0.15s ease, color 0.15s ease;
    }

    .password-toggle:hover:not(:disabled),
    .password-toggle:focus-visible {
        background-color: var(--accent-tint);
        outline: 0;
    }

    .password-toggle:focus-visible {
        box-shadow: 0 0 0 2px var(--accent);
    }

    .password-toggle:disabled {
        opacity: 0.5;
        cursor: default;
    }

    .password-caps {
        margin: 0;
        color: var(--danger);
        font-size: 12px;
        font-weight: 500;
        line-height: 1.4;
    }
`
