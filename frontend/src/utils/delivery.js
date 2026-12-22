export const COURIER_COST = 499
export const FREE_DELIVERY_FROM = 10000
export const PICKUP_ADDRESS = "г. Москва, ул. Тверская, 1"

export const DELIVERY_LABELS = {
    pickup: "Самовывоз",
    courier: "Курьер"
}

export const PAYMENT_LABELS = {
    online: "Онлайн-оплата картой",
    card: "Картой при получении",
    cash: "Наличными при получении"
}

export const PAYMENT_STATUS_LABELS = {
    unpaid: "Не оплачен",
    pending: "Ожидает оплаты",
    paid: "Оплачен",
    refunded: "Возврат"
}

// Курьер стоит COURIER_COST и бесплатен от FREE_DELIVERY_FROM, самовывоз бесплатный
export const getDeliveryCost = (deliveryMethod, itemsTotal) =>
    deliveryMethod === "courier" && itemsTotal < FREE_DELIVERY_FROM ? COURIER_COST : 0
