import styled from "styled-components"
import { getAndroidApkUrl } from "../../api"
import AndroidSVG from "../../assets/svg/android.svg?react"

// Внутри установленного Capacitor-приложения не предлагаем скачивать APK повторно
const isNativeApp = () => (
    typeof window !== "undefined"
    && typeof window.Capacitor?.isNativePlatform === "function"
    && window.Capacitor.isNativePlatform()
)

const FooterContainer = ({ className }) => {
    const native = isNativeApp()

    return (
        <footer className={className}>
            <div className="footer-inner">
                <div className="footer-top">
                    <div className="footer-about">
                        <p className="footer-brand">
                            Витрина
                            <span>со вкусом</span>
                        </p>
                        <p className="footer-tagline">
                            Понятный интернет-магазин товаров для дома, спорта и хорошего настроения — с доставкой и самовывозом.
                        </p>
                    </div>

                    {native ? (
                        <div className="app-card app-installed">
                            <span className="app-icon" aria-hidden="true"><AndroidSVG /></span>
                            <div className="app-copy">
                                <p className="app-title">Приложение установлено</p>
                                <p className="app-text">Вы открываете «Витрину» в мобильном приложении для Android.</p>
                            </div>
                        </div>
                    ) : (
                        <div className="app-card">
                            <span className="app-icon" aria-hidden="true"><AndroidSVG /></span>
                            <div className="app-copy">
                                <p className="app-title">Приложение для Android</p>
                                <p className="app-text">
                                    Установите «Витрину» на телефон: каталог, корзина и заказы всегда под рукой. APK · Android 6.0+
                                </p>
                            </div>
                            <a
                                className="app-btn"
                                href={getAndroidApkUrl()}
                                download="vitrina-android.apk"
                                title="Скачать APK для Android"
                                aria-label="Скачать для Android"
                            >
                                <AndroidSVG aria-hidden="true" />
                                <span className="app-btn-text">
                                    <span className="app-btn-small">Скачать для</span>
                                    <span className="app-btn-big">Android</span>
                                </span>
                            </a>
                        </div>
                    )}
                </div>

                <div className="footer-bottom">
                    <span>© 2026 «Витрина со вкусом»</span>
                    <span>Онлайн-оплата и оплата при получении · Самовывоз и доставка курьером</span>
                </div>
            </div>
        </footer>
    )
}

export const Footer = styled(FooterContainer)`
    margin-top: auto;
    width: 100%;
    background-color: var(--ink);
    color: #f4f6f3;

    .footer-inner {
        width: 100%;
        max-width: var(--container);
        margin: 0 auto;
        padding: 34px 24px 22px;
        display: flex;
        flex-direction: column;
        gap: 24px;
    }

    .footer-top {
        display: grid;
        grid-template-columns: minmax(0, 0.8fr) minmax(0, 1.4fr);
        gap: 24px;
        align-items: center;
    }

    .footer-brand {
        font-size: 22px;
        font-weight: 800;
        letter-spacing: -0.02em;
        line-height: 1.1;
    }

    .footer-brand span {
        display: block;
        margin-top: 5px;
        font-size: 10px;
        font-weight: 600;
        letter-spacing: 0.2em;
        text-transform: uppercase;
        color: var(--highlight);
    }

    .footer-tagline {
        margin-top: 10px;
        max-width: 320px;
        font-size: 13px;
        line-height: 1.55;
        color: rgba(244, 246, 243, 0.68);
    }

    .app-card {
        display: grid;
        grid-template-columns: auto minmax(0, 1fr) auto;
        align-items: center;
        gap: 14px;
        padding: 16px;
        border: 1px solid rgba(255, 255, 255, 0.12);
        border-radius: 18px;
        background: linear-gradient(135deg, #14503e 0%, #0e5c44 58%, #0a4634 100%);
        box-shadow: 0 18px 36px -24px rgba(0, 0, 0, 0.55);
    }

    .app-card.app-installed {
        grid-template-columns: auto minmax(0, 1fr);
    }

    .app-icon {
        width: 48px;
        height: 48px;
        flex-shrink: 0;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border-radius: 14px;
        background-color: var(--highlight);
        color: var(--highlight-ink);
    }

    .app-icon svg {
        width: 28px;
        height: 28px;
        display: block;
    }

    .app-copy {
        min-width: 0;
    }

    .app-title {
        font-size: 15px;
        font-weight: 700;
        line-height: 1.3;
    }

    .app-text {
        margin-top: 3px;
        font-size: 12.5px;
        line-height: 1.45;
        color: rgba(255, 255, 255, 0.75);
    }

    /* Кнопка в стиле бейджей магазинов приложений: тёмная плашка с иконкой Android */
    .app-btn {
        display: inline-flex;
        align-items: center;
        justify-content: flex-start;
        gap: 10px;
        min-height: 56px;
        padding: 7px 18px 7px 14px;
        border: 1px solid rgba(255, 255, 255, 0.18);
        border-radius: 12px;
        background-color: #0b0f0d;
        color: #ffffff;
        text-decoration: none;
        white-space: nowrap;
        transition: background-color 0.15s ease, border-color 0.15s ease, transform 0.15s ease, box-shadow 0.15s ease;
    }

    .app-btn > svg {
        width: 30px;
        height: 30px;
        display: block;
        flex-shrink: 0;
        color: #3ddc84;
    }

    .app-btn-text {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 2px;
        text-align: left;
    }

    .app-btn-small {
        font-size: 9.5px;
        font-weight: 600;
        line-height: 1;
        letter-spacing: 0.09em;
        text-transform: uppercase;
        color: rgba(255, 255, 255, 0.72);
    }

    .app-btn-big {
        font-size: 20px;
        font-weight: 700;
        line-height: 1.05;
        letter-spacing: -0.01em;
        color: #ffffff;
    }

    .app-btn:hover {
        background-color: #16211d;
        border-color: rgba(255, 255, 255, 0.34);
        transform: translateY(-1px);
    }

    .app-btn:focus-visible {
        outline: 0;
        box-shadow: 0 0 0 3px rgba(255, 212, 71, 0.45);
    }

    .footer-bottom {
        display: flex;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 8px 16px;
        padding-top: 16px;
        border-top: 1px solid rgba(255, 255, 255, 0.12);
        color: rgba(244, 246, 243, 0.55);
        font-size: 12px;
        line-height: 1.5;
    }

    @media (max-width: 860px) {
        .footer-top {
            grid-template-columns: 1fr;
            gap: 18px;
        }

        .footer-tagline {
            max-width: none;
        }
    }

    @media (max-width: 640px) {
        .footer-inner {
            padding: 26px 16px 20px;
            gap: 18px;
        }

        .app-card {
            grid-template-columns: auto minmax(0, 1fr);
            padding: 14px;
            gap: 12px;
        }

        .app-btn {
            grid-column: 1 / -1;
            width: 100%;
            justify-content: center;
        }

        .footer-bottom {
            flex-direction: column;
            gap: 4px;
        }
    }
`
