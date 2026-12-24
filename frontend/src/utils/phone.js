// Форматирует российский номер в маску +7 900 123-45-67 по мере ввода.
// Понимает вставку «8 900…», «900…», «+7 900…»; всё, кроме цифр, отбрасывает.
export const formatPhoneInput = (value) => {
    let digits = String(value ?? "").replace(/\D/g, "")
    if (!digits) return ""

    if (digits[0] === "8") digits = `7${digits.slice(1)}`
    else if (digits[0] !== "7") digits = `7${digits}`
    digits = digits.slice(0, 11)

    const rest = digits.slice(1)
    let result = "+7"
    if (rest.length > 0) result += ` ${rest.slice(0, 3)}`
    if (rest.length > 3) result += ` ${rest.slice(3, 6)}`
    if (rest.length > 6) result += `-${rest.slice(6, 8)}`
    if (rest.length > 8) result += `-${rest.slice(8, 10)}`
    return result
}

// Количество цифр в номере (для валидации)
export const getPhoneDigits = (value) => String(value ?? "").replace(/\D/g, "")
