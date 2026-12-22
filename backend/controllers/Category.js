const { query } = require("../db")

const getCategories = async () => {
    const { rows } = await query("SELECT id AS _id, title, name FROM categories ORDER BY id")
    return rows
}

const addCategory = async (data) => {
    await query(
        "INSERT INTO categories (title, name) VALUES ($1, $2)",
        [data.title, data.name]
    )
    return await getCategories()
}

const updateCategory = async (data) => {
    await query(
        "UPDATE categories SET title = $1, name = $2 WHERE id = $3",
        [data.title, data.name, data._id]
    )
    return await getCategories()
}

const deleteCategory = async (id) => {
    try {
        await query("DELETE FROM categories WHERE id = $1", [id])
    } catch (e) {
        // 23503 — foreign_key_violation, 23001 — restrict_violation (ON DELETE RESTRICT)
        if (e.code === "23001" || e.code === "23503") {
            throw new Error("Cannot delete a category that still has products")
        }
        throw e
    }
    return await getCategories()
}

module.exports = { getCategories, addCategory, updateCategory, deleteCategory }
