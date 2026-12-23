import styled from "styled-components"
import { useId, useState } from "react"

const MAX_PHOTO_SIZE = 5 * 1024 * 1024
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"]

export const PHOTO_ERRORS = {
    type: "Можно загрузить только JPG, PNG или WebP",
    size: "Каждое фото должно быть не больше 5 МБ",
    count: (maxPhotos) => `К отзыву можно прикрепить не больше ${maxPhotos} фото`
}

// Поле «Фото» в форме отзыва: до 4 файлов JPG/PNG/WebP по 5 МБ, превью сохранённых и новых фото
const ReviewPhotoPickerContainer = ({
    className,
    id,
    existingPhotos = [],
    newPhotos = [],
    maxPhotos = 4,
    onAddFiles,
    onRemoveExisting,
    onRemoveNew,
    disabled = false
}) => {
    const generatedId = useId()
    const inputId = id || `review-photos-${generatedId.replace(/:/g, "")}`
    const [error, setError] = useState("")

    const total = existingPhotos.length + newPhotos.length
    const isFull = total >= maxPhotos
    const isDisabled = disabled || isFull

    const handleChange = (event) => {
        const files = Array.from(event.target.files || [])
        event.target.value = ""
        if (files.length === 0) return

        const available = Math.max(0, maxPhotos - total)
        const accepted = []
        let message = ""

        for (const file of files) {
            if (!ALLOWED_TYPES.includes(file.type)) {
                message ||= PHOTO_ERRORS.type
                continue
            }
            if (file.size > MAX_PHOTO_SIZE) {
                message ||= PHOTO_ERRORS.size
                continue
            }
            if (accepted.length >= available) {
                message ||= PHOTO_ERRORS.count(maxPhotos)
                continue
            }
            accepted.push(file)
        }

        setError(message)
        if (accepted.length > 0 && onAddFiles) onAddFiles(accepted)
    }

    const clearError = () => setError("")

    return (
        <div className={className}>
            <div className="photo-field-head">
                <span className="photo-label">
                    Фото
                    <span className="photo-count">{total}/{maxPhotos}</span>
                </span>
                <label className={isDisabled ? "photo-add disabled" : "photo-add"} htmlFor={inputId}>
                    <input
                        id={inputId}
                        className="photo-input"
                        type="file"
                        accept={ALLOWED_TYPES.join(",")}
                        multiple
                        onChange={handleChange}
                        disabled={isDisabled}
                        aria-label="Прикрепить фото к отзыву"
                    />
                    Прикрепить фото
                </label>
            </div>

            {(existingPhotos.length > 0 || newPhotos.length > 0) && (
                <ul className="photo-previews">
                    {existingPhotos.map((url) => (
                        <li key={`existing-${url}`}>
                            <img src={url} alt="Сохранённое фото отзыва" />
                            <button
                                type="button"
                                className="photo-remove"
                                onClick={() => { clearError(); if (onRemoveExisting) onRemoveExisting(url) }}
                                disabled={disabled}
                                aria-label="Убрать сохранённое фото"
                            >
                                ×
                            </button>
                        </li>
                    ))}
                    {newPhotos.map((photo, index) => (
                        <li key={`new-${index}-${photo.preview || photo.file?.name || ""}`}>
                            {photo.preview
                                ? <img src={photo.preview} alt={`Новое фото ${index + 1}`} />
                                : <span className="photo-placeholder" aria-hidden="true">Фото</span>}
                            <button
                                type="button"
                                className="photo-remove"
                                onClick={() => { clearError(); if (onRemoveNew) onRemoveNew(index) }}
                                disabled={disabled}
                                aria-label={`Убрать новое фото ${index + 1}`}
                            >
                                ×
                            </button>
                        </li>
                    ))}
                </ul>
            )}

            <p className="photo-hint">
                JPG, PNG или WebP, до 5 МБ каждое, не больше {maxPhotos} фото. Большие фото сжимаются автоматически.
            </p>
            {error && <p className="photo-error" role="alert">{error}</p>}
        </div>
    )
}

export const ReviewPhotoPicker = styled(ReviewPhotoPickerContainer)`
    display: flex;
    flex-direction: column;
    gap: 8px;

    .photo-field-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
    }

    .photo-label {
        display: inline-flex;
        align-items: baseline;
        gap: 8px;
        font-size: 13px;
        font-weight: 600;
    }

    .photo-count {
        font-size: 12px;
        font-weight: 500;
        color: var(--muted);
        font-variant-numeric: tabular-nums;
    }

    .photo-add {
        position: relative;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        height: 34px;
        padding: 0 12px;
        border: 1px solid rgba(14, 92, 68, 0.28);
        border-radius: 10px;
        background-color: var(--accent-tint);
        color: var(--accent);
        font-size: 13px;
        font-weight: 600;
        line-height: 1;
        white-space: nowrap;
        cursor: pointer;
        transition: background-color 0.15s ease, border-color 0.15s ease;
    }

    .photo-add:hover {
        border-color: var(--accent);
        background-color: #d6e9e1;
    }

    .photo-add:has(.photo-input:focus-visible) {
        outline: 2px solid var(--accent);
        outline-offset: 2px;
    }

    .photo-add.disabled {
        opacity: 0.55;
        cursor: default;
        pointer-events: none;
    }

    .photo-input {
        position: absolute;
        width: 1px;
        height: 1px;
        opacity: 0;
        overflow: hidden;
    }

    .photo-previews {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 8px;
        list-style: none;
    }

    .photo-previews li {
        position: relative;
        aspect-ratio: 1;
        border: 1px solid var(--border);
        border-radius: 10px;
        overflow: hidden;
        background-color: var(--surface-muted);
    }

    .photo-previews img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
    }

    .photo-placeholder {
        width: 100%;
        height: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 12px;
        color: var(--muted);
    }

    .photo-remove {
        position: absolute;
        top: 4px;
        right: 4px;
        width: 24px;
        height: 24px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border-radius: 50%;
        background-color: rgba(22, 33, 29, 0.78);
        color: #fff;
        font-size: 16px;
        line-height: 1;
        cursor: pointer;
        transition: background-color 0.15s ease;
    }

    .photo-remove:hover:not(:disabled) {
        background-color: var(--danger);
    }

    .photo-remove:disabled {
        opacity: 0.5;
        cursor: default;
    }

    .photo-hint {
        font-size: 12px;
        line-height: 1.4;
        color: var(--muted);
    }

    .photo-error {
        padding: 8px 10px;
        border-radius: var(--radius-sm);
        background-color: var(--danger-tint);
        color: var(--danger);
        font-size: 13px;
        line-height: 1.4;
    }

    @media (max-width: 640px) {
        .photo-field-head {
            flex-wrap: wrap;
        }
    }
`
