// Недавно просмотренные товары: компактные снимки карточек в localStorage.
// Подписка через useSyncExternalStore обновляет блок «Вы смотрели» без перезагрузки страницы.

export const RECENTLY_VIEWED_KEY = "recentlyViewed"
export const MAX_RECENTLY_VIEWED = 8

const listeners = new Set()

const emitChange = () => {
    listeners.forEach((listener) => listener())
}

const hasStorage = () => typeof window !== "undefined" && Boolean(window.localStorage)

export const getRecentlyViewedSnapshot = () => {
    if (!hasStorage()) return "[]"
    try {
        return window.localStorage.getItem(RECENTLY_VIEWED_KEY) || "[]"
    } catch {
        return "[]"
    }
}

export const parseRecentlyViewed = (snapshot = "[]") => {
    try {
        const parsed = JSON.parse(snapshot)
        if (!Array.isArray(parsed)) return []
        return parsed
            .filter((item) => item && item._id !== undefined && item._id !== null && typeof item.title === "string")
            .slice(0, MAX_RECENTLY_VIEWED)
    } catch {
        return []
    }
}

export const readRecentlyViewed = () => parseRecentlyViewed(getRecentlyViewedSnapshot())

const toSnapshot = (product) => {
    if (!product || product._id === undefined || product._id === null || !product.title) return null
    return {
        _id: product._id,
        title: product.title,
        price: Number(product.price) || 0,
        image_url: product.image_url || "",
        count: product.count,
        discount: Number(product.discount) || 0,
        rating_average: Number(product.rating_average) || 0,
        rating_count: Number(product.rating_count) || 0,
        badges: Array.isArray(product.badges) ? product.badges : [],
        category: product.category || null
    }
}

export const saveRecentlyViewedProduct = (product) => {
    const snapshot = toSnapshot(product)
    if (!snapshot) return readRecentlyViewed()

    const next = [
        snapshot,
        ...readRecentlyViewed().filter((item) => String(item._id) !== String(snapshot._id))
    ].slice(0, MAX_RECENTLY_VIEWED)

    if (hasStorage()) {
        try {
            window.localStorage.setItem(RECENTLY_VIEWED_KEY, JSON.stringify(next))
        } catch {
            // Хранилище может быть недоступно (приватный режим, переполнение) — блок просто не обновится
        }
    }
    emitChange()
    return next
}

export const clearRecentlyViewed = () => {
    if (hasStorage()) {
        try {
            window.localStorage.removeItem(RECENTLY_VIEWED_KEY)
        } catch {
            // ignore
        }
    }
    emitChange()
    return []
}

// Подписка для useSyncExternalStore: свои изменения и изменения в других вкладках
export const subscribeRecentlyViewed = (listener) => {
    listeners.add(listener)

    if (typeof window === "undefined") {
        return () => listeners.delete(listener)
    }

    const handleStorage = (event) => {
        if (event.key === RECENTLY_VIEWED_KEY || event.key === null) listener()
    }
    window.addEventListener("storage", handleStorage)

    return () => {
        listeners.delete(listener)
        window.removeEventListener("storage", handleStorage)
    }
}
