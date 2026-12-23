import { formRequest, jsonRequest } from "./request"

// Без фото и без управления сохранёнными фото отправляем обычный JSON
export const postProductReview = (productId, data, photos = []) => {
    if (!photos.length) return jsonRequest(`/product/${productId}/reviews`, "POST", data)

    const formData = new FormData()
    formData.append("rating", data.rating)
    formData.append("text", data.text ?? "")
    photos.forEach((photo) => formData.append("photos", photo))
    return formRequest(`/product/${productId}/reviews`, "POST", formData)
}
