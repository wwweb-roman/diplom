// Сжатие фото отзыва на клиенте перед загрузкой: уменьшаем длинную сторону до 1600 px
// и перекодируем в JPEG/WebP. При любой ошибке возвращаем исходный файл.

export const COMPRESSION_MAX_SIDE = 1600
export const COMPRESSION_QUALITY = 0.82
export const COMPRESSION_SKIP_SIZE = 400 * 1024

const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"]
const MAX_SOURCE_SIDE = 12000

export const calculateTargetSize = (width, height, maxSide = COMPRESSION_MAX_SIDE) => {
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
        return { width, height }
    }
    const scale = Math.min(1, maxSide / Math.max(width, height))
    return {
        width: Math.max(1, Math.round(width * scale)),
        height: Math.max(1, Math.round(height * scale))
    }
}

const loadImage = (src) => new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error("Не удалось прочитать изображение"))
    image.src = src
})

const canvasToBlob = (canvas, type, quality) => new Promise((resolve) => {
    if (typeof canvas.toBlob !== "function") {
        resolve(null)
        return
    }
    canvas.toBlob((blob) => resolve(blob), type, quality)
})

const getExtension = (type) => {
    if (type === "image/webp") return "webp"
    if (type === "image/png") return "png"
    return "jpg"
}

const renameFile = (name, type) => {
    const base = String(name || "photo").replace(/\.[^.]+$/, "") || "photo"
    return `${base}.${getExtension(type)}`
}

export const compressImageFile = async (file, options = {}) => {
    if (!file || !ALLOWED_TYPES.includes(file.type)) return file

    const maxSide = options.maxSide || COMPRESSION_MAX_SIDE
    const quality = options.quality || COMPRESSION_QUALITY
    const skipSize = options.skipSize ?? COMPRESSION_SKIP_SIZE

    if (
        typeof document === "undefined" ||
        typeof Image === "undefined" ||
        typeof URL === "undefined" ||
        typeof URL.createObjectURL !== "function"
    ) {
        return file
    }

    let objectUrl = ""
    try {
        objectUrl = URL.createObjectURL(file)
        const image = await loadImage(objectUrl)
        const sourceWidth = image.naturalWidth || image.width
        const sourceHeight = image.naturalHeight || image.height

        if (!sourceWidth || !sourceHeight || Math.max(sourceWidth, sourceHeight) > MAX_SOURCE_SIDE) {
            return file
        }

        const target = calculateTargetSize(sourceWidth, sourceHeight, maxSide)
        const needsResize = target.width < sourceWidth || target.height < sourceHeight
        // Небольшие изображения без изменения размера не трогаем
        if (!needsResize && file.size <= skipSize) return file

        const canvas = document.createElement("canvas")
        canvas.width = target.width
        canvas.height = target.height
        const context = canvas.getContext && canvas.getContext("2d")
        if (!context) return file

        const outputType = file.type === "image/jpeg" ? "image/jpeg" : "image/webp"
        if (outputType === "image/jpeg") {
            // У JPEG нет прозрачности — подкладываем белый фон
            context.fillStyle = "#ffffff"
            context.fillRect(0, 0, target.width, target.height)
        }
        context.drawImage(image, 0, 0, target.width, target.height)

        const blob = await canvasToBlob(canvas, outputType, quality)
        if (!blob || blob.size === 0 || blob.size >= file.size) return file

        const finalType = blob.type || outputType
        return new File([blob], renameFile(file.name, finalType), {
            type: finalType,
            lastModified: Date.now()
        })
    } catch {
        return file
    } finally {
        if (objectUrl && typeof URL.revokeObjectURL === "function") {
            URL.revokeObjectURL(objectUrl)
        }
    }
}
