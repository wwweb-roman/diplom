let nextToastId = 0

// Глобальное всплывающее уведомление (тост): success / info / error
export const actionToast = ({ message, type = "success", duration = 3200 } = {}) => {
    nextToastId += 1
    return {
        type: "ADD_TOAST",
        payload: {
            id: nextToastId,
            message: message || "",
            type,
            duration
        }
    }
}

export const actionRemoveToast = (id) => ({
    type: "REMOVE_TOAST",
    payload: id
})
