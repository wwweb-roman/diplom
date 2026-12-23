// Добавление следующей порции товаров в ленту каталога (бесконечная прокрутка)
export const actionAppendProducts = ({ items, total, page }) => {
    return {
        type: "APPEND_PRODUCTS",
        payload: { items, total, page }
    }
}
