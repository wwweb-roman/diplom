const fs = require("fs")
const path = require("path")
const crypto = require("crypto")
const multer = require("multer")

// Загруженные пользователями файлы (по умолчанию backend/uploads, в тестах — временная папка)
const UPLOADS_ROOT = process.env.UPLOADS_DIR
    ? path.resolve(process.env.UPLOADS_DIR)
    : path.join(__dirname, "..", "uploads")
const REVIEW_PHOTOS_DIR = path.join(UPLOADS_ROOT, "reviews")
// Демо-фото из seed-data.json лежат в репозитории и отдаются отдельным префиксом
const SEED_PHOTOS_DIR = path.join(__dirname, "..", "db", "seed-photos")

const REVIEW_PHOTOS_URL_PREFIX = "/uploads/reviews/"
const MAX_REVIEW_PHOTOS = 4
const MAX_REVIEW_PHOTO_SIZE = 5 * 1024 * 1024

const ALLOWED_PHOTO_TYPES = new Map([
    ["image/jpeg", ".jpg"],
    ["image/png", ".png"],
    ["image/webp", ".webp"]
])

class PhotoUploadError extends Error {
    constructor(message, status = 400) {
        super(message)
        this.status = status
    }
}

fs.mkdirSync(REVIEW_PHOTOS_DIR, { recursive: true })

const storage = multer.diskStorage({
    destination(req, file, cb) {
        fs.mkdir(REVIEW_PHOTOS_DIR, { recursive: true }, (error) => cb(error, REVIEW_PHOTOS_DIR))
    },
    filename(req, file, cb) {
        const extension = ALLOWED_PHOTO_TYPES.get(file.mimetype) || ""
        cb(null, `${Date.now()}-${crypto.randomUUID()}${extension}`)
    }
})

const reviewPhotoUpload = multer({
    storage,
    limits: {
        fileSize: MAX_REVIEW_PHOTO_SIZE,
        files: MAX_REVIEW_PHOTOS
    },
    fileFilter(req, file, cb) {
        if (!ALLOWED_PHOTO_TYPES.has(file.mimetype)) {
            cb(new PhotoUploadError("Можно загрузить только JPG, PNG или WebP"))
            return
        }
        cb(null, true)
    }
}).array("photos", MAX_REVIEW_PHOTOS)

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

// Определяет реальный тип изображения по сигнатуре файла, а не по заявленному клиентом MIME
const detectPhotoMime = (filePath) => {
    const buffer = Buffer.alloc(12)
    let bytesRead = 0
    const fd = fs.openSync(filePath, "r")
    try {
        bytesRead = fs.readSync(fd, buffer, 0, buffer.length, 0)
    } finally {
        fs.closeSync(fd)
    }

    if (bytesRead >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
        return "image/jpeg"
    }
    if (bytesRead >= 8 && buffer.subarray(0, 8).equals(PNG_SIGNATURE)) {
        return "image/png"
    }
    if (
        bytesRead >= 12
        && buffer.subarray(0, 4).toString("ascii") === "RIFF"
        && buffer.subarray(8, 12).toString("ascii") === "WEBP"
    ) {
        return "image/webp"
    }
    return null
}

const uploadedPhotosAreValid = (files = []) => {
    const list = Array.isArray(files) ? files : []
    return list.every((file) => {
        if (!file?.path) return false
        try {
            return detectPhotoMime(file.path) === file.mimetype
        } catch {
            return false
        }
    })
}

// Ошибки multer (размер, количество, тип) возвращаем в общем формате API и убираем уже записанные файлы
const handleReviewPhotoUpload = (req, res, next) => {
    reviewPhotoUpload(req, res, async (error) => {
        if (!error) {
            if (uploadedPhotosAreValid(req.files)) {
                next()
                return
            }
            await removeUploadedFiles(req.files)
            res.status(400).send({
                error: "Можно загрузить только настоящие изображения JPG, PNG или WebP",
                data: null
            })
            return
        }

        try {
            if (error.code === "LIMIT_FILE_SIZE") {
                res.status(413).send({ error: "Каждое фото должно быть не больше 5 МБ", data: null })
                return
            }
            if (error.code === "LIMIT_FILE_COUNT" || error.code === "LIMIT_UNEXPECTED_FILE") {
                res.status(400).send({ error: "К отзыву можно прикрепить не больше 4 фото", data: null })
                return
            }
            res.status(error.status || 400).send({
                error: error.status ? error.message : "Не удалось загрузить фото",
                data: null
            })
        } finally {
            await removeUploadedFiles(req.files || [])
        }
    })
}

const photoUrl = (file) => `${REVIEW_PHOTOS_URL_PREFIX}${file.filename}`

const safeUnlink = async (filePath) => {
    try {
        await fs.promises.unlink(filePath)
    } catch (error) {
        if (error.code !== "ENOENT") {
            console.error("Не удалось удалить файл:", error.message)
        }
    }
}

// Удаляет только что загруженные multer файлы (например, при ошибке валидации отзыва)
const removeUploadedFiles = async (files = []) => {
    const list = Array.isArray(files) ? files : []
    await Promise.all(list.filter((file) => file?.path).map((file) => safeUnlink(file.path)))
}

// Удаляет файлы отзывов по их публичным URL; демо-фото из /uploads/seed не трогает
const removeReviewPhotoUrls = async (urls = []) => {
    const list = Array.isArray(urls) ? urls : []
    const targets = list
        .filter((url) => typeof url === "string" && url.startsWith(REVIEW_PHOTOS_URL_PREFIX))
        .map((url) => path.join(REVIEW_PHOTOS_DIR, path.basename(url)))
    await Promise.all(targets.map((target) => safeUnlink(target)))
}

module.exports = {
    UPLOADS_ROOT,
    REVIEW_PHOTOS_DIR,
    SEED_PHOTOS_DIR,
    REVIEW_PHOTOS_URL_PREFIX,
    MAX_REVIEW_PHOTOS,
    MAX_REVIEW_PHOTO_SIZE,
    PhotoUploadError,
    handleReviewPhotoUpload,
    photoUrl,
    removeUploadedFiles,
    removeReviewPhotoUrls
}
