import styled from "styled-components"
import { useCallback, useEffect, useMemo, useState } from "react"

const normalizePhotos = (photos) => (
    Array.isArray(photos)
        ? photos.filter((photo) => typeof photo === "string" && photo.trim())
        : []
)

// Фото из отзыва: превью-сетка и полноэкранный просмотр с листанием и управлением с клавиатуры
const ReviewPhotosContainer = ({ className, photos, author = "" }) => {
    const list = useMemo(() => normalizePhotos(photos), [photos])
    const photosKey = list.join("|")
    // Номер открытого фото привязан к текущему списку: при смене photos просмотр закрывается без лишних эффектов
    const [viewer, setViewer] = useState({ key: null, index: null })

    const activeIndex = viewer.key === photosKey ? viewer.index : null
    const openPhoto = useCallback((index) => setViewer({ key: photosKey, index }), [photosKey])
    const close = useCallback(() => setViewer({ key: null, index: null }), [])
    const showPrev = useCallback(() => {
        setViewer((current) => {
            if (current.key !== photosKey || current.index === null) return current
            return { key: photosKey, index: (current.index - 1 + list.length) % list.length }
        })
    }, [photosKey, list.length])
    const showNext = useCallback(() => {
        setViewer((current) => {
            if (current.key !== photosKey || current.index === null) return current
            return { key: photosKey, index: (current.index + 1) % list.length }
        })
    }, [photosKey, list.length])

    const isOpen = activeIndex !== null && activeIndex >= 0 && activeIndex < list.length
    const activePhoto = isOpen ? list[activeIndex] : null

    useEffect(() => {
        if (!isOpen) return undefined
        const handleKeyDown = (event) => {
            if (event.key === "Escape") close()
            else if (event.key === "ArrowLeft") showPrev()
            else if (event.key === "ArrowRight") showNext()
        }
        window.addEventListener("keydown", handleKeyDown)
        return () => window.removeEventListener("keydown", handleKeyDown)
    }, [isOpen, close, showPrev, showNext])

    if (list.length === 0) return null

    const authorSuffix = author ? ` — ${author}` : ""

    return (
        <div className={className}>
            <div className="review-photo-list" role="group" aria-label="Фото из отзыва">
                {list.map((photo, index) => (
                    <button
                        key={`${photo}-${index}`}
                        type="button"
                        className="review-photo-thumb"
                        onClick={() => openPhoto(index)}
                        aria-label={`Открыть фото ${index + 1} из отзыва${authorSuffix}`}
                    >
                        <img src={photo} alt={`Фото ${index + 1} из отзыва${authorSuffix}`} loading="lazy" />
                    </button>
                ))}
            </div>

            {activePhoto && (
                <div
                    className="photo-lightbox"
                    role="dialog"
                    aria-modal="true"
                    aria-label="Просмотр фото из отзыва"
                    onClick={close}
                >
                    <button type="button" className="lightbox-close" onClick={close} aria-label="Закрыть фото" autoFocus>×</button>

                    {list.length > 1 && (
                        <button
                            type="button"
                            className="lightbox-nav prev"
                            onClick={(event) => { event.stopPropagation(); showPrev() }}
                            aria-label="Предыдущее фото"
                        >
                            ‹
                        </button>
                    )}

                    <img
                        className="lightbox-image"
                        src={activePhoto}
                        alt={`Фото ${activeIndex + 1} из отзыва${authorSuffix}`}
                        onClick={(event) => event.stopPropagation()}
                    />

                    {list.length > 1 && (
                        <button
                            type="button"
                            className="lightbox-nav next"
                            onClick={(event) => { event.stopPropagation(); showNext() }}
                            aria-label="Следующее фото"
                        >
                            ›
                        </button>
                    )}

                    {list.length > 1 && (
                        <span className="lightbox-counter">{activeIndex + 1} / {list.length}</span>
                    )}
                </div>
            )}
        </div>
    )
}

export const ReviewPhotos = styled(ReviewPhotosContainer)`
    .review-photo-list {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin-top: 2px;
    }

    .review-photo-thumb {
        width: 88px;
        height: 88px;
        padding: 0;
        border: 1px solid var(--border);
        border-radius: 12px;
        overflow: hidden;
        background-color: var(--surface-muted);
        cursor: zoom-in;
        transition: border-color 0.15s ease, box-shadow 0.15s ease, transform 0.15s ease;
    }

    .review-photo-thumb img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
        transition: transform 0.2s ease;
    }

    .review-photo-thumb:hover {
        border-color: var(--accent);
        box-shadow: 0 8px 18px -12px rgba(22, 33, 29, 0.5);
        transform: translateY(-1px);
    }

    .review-photo-thumb:hover img {
        transform: scale(1.05);
    }

    .photo-lightbox {
        position: fixed;
        inset: 0;
        z-index: 1000;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 24px;
        background-color: rgba(10, 16, 14, 0.86);
        backdrop-filter: blur(4px);
    }

    .lightbox-image {
        max-width: min(920px, 92vw);
        max-height: 84vh;
        width: auto;
        height: auto;
        object-fit: contain;
        border-radius: 16px;
        background-color: #111;
        box-shadow: 0 30px 80px -24px rgba(0, 0, 0, 0.7);
    }

    .lightbox-close {
        position: absolute;
        top: 20px;
        right: 24px;
        width: 44px;
        height: 44px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border-radius: 50%;
        background-color: rgba(255, 255, 255, 0.14);
        color: #fff;
        font-size: 30px;
        line-height: 1;
        cursor: pointer;
        transition: background-color 0.15s ease;
    }

    .lightbox-close:hover {
        background-color: rgba(255, 255, 255, 0.26);
    }

    .lightbox-nav {
        position: absolute;
        top: 50%;
        transform: translateY(-50%);
        width: 48px;
        height: 48px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border-radius: 50%;
        background-color: rgba(255, 255, 255, 0.14);
        color: #fff;
        font-size: 34px;
        line-height: 1;
        cursor: pointer;
        transition: background-color 0.15s ease;
    }

    .lightbox-nav:hover {
        background-color: rgba(255, 255, 255, 0.26);
    }

    .lightbox-nav.prev {
        left: 24px;
    }

    .lightbox-nav.next {
        right: 24px;
    }

    .lightbox-counter {
        position: absolute;
        bottom: 22px;
        left: 50%;
        transform: translateX(-50%);
        padding: 4px 12px;
        border-radius: 999px;
        background-color: rgba(0, 0, 0, 0.4);
        color: rgba(255, 255, 255, 0.9);
        font-size: 13px;
        font-variant-numeric: tabular-nums;
        pointer-events: none;
    }

    @media (max-width: 640px) {
        .review-photo-thumb {
            width: 76px;
            height: 76px;
        }

        .lightbox-nav.prev {
            left: 8px;
        }

        .lightbox-nav.next {
            right: 8px;
        }

        .lightbox-close {
            top: 12px;
            right: 12px;
        }
    }
`
