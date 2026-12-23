import { formRequest, jsonRequest } from "./request"

// При редактировании фото уходят multipart-ом: keep_photos — какие сохранённые фото оставить,
// photos — новые файлы. JSON-ветка сохранена для обновлений без фото.
export const putProductReview = (productId, data, photos = []) => {
    if (!photos.length && data.keep_photos === undefined) {
        return jsonRequest(`/product/${productId}/reviews`, "PUT", data)
    }

    const formData = new FormData()
    formData.append("rating", data.rating)
    formData.append("text", data.text ?? "")
    if (data.keep_photos !== undefined) {
        formData.append("keep_photos", JSON.stringify(data.keep_photos))
    }
    photos.forEach((photo) => formData.append("photos", photo))
    return formRequest(`/product/${productId}/reviews`, "PUT", formData)
}
