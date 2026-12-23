const { query } = require("../db")

// Товар считается «заканчивающимся», если на складе не больше этого количества
const LOW_STOCK_THRESHOLD = 5

const getDashboard = async () => {
    const [
        ordersSummaryRes,
        ordersByStatusRes,
        usersRes,
        productsRes,
        lowStockRes,
        reviewsRes,
        topProductsRes,
        recentOrdersRes,
        salesByDayRes,
        salesByCategoryRes
    ] = await Promise.all([
        // Выручка и число заказов без отменённых
        query(
            `SELECT COALESCE(SUM(total), 0)::int AS revenue,
                    COUNT(*)::int AS active_orders
             FROM orders
             WHERE status <> 'cancelled'`
        ),
        query("SELECT status, COUNT(*)::int AS count FROM orders GROUP BY status"),
        query("SELECT COUNT(*)::int AS count FROM users"),
        query(
            `SELECT COUNT(*)::int AS total,
                    COUNT(*) FILTER (WHERE count = 0)::int AS out_of_stock,
                    COUNT(*) FILTER (WHERE count > 0 AND count <= $1)::int AS low_stock
             FROM products`,
            [LOW_STOCK_THRESHOLD]
        ),
        query(
            `SELECT id AS _id, title, count
             FROM products
             WHERE count <= $1
             ORDER BY count ASC, title ASC
             LIMIT 10`,
            [LOW_STOCK_THRESHOLD]
        ),
        query(
            `SELECT COUNT(*)::int AS count,
                    COALESCE(ROUND(AVG(rating)::numeric, 1), 0)::float AS average
             FROM reviews`
        ),
        // Топ продаж по количеству среди неотменённых заказов
        query(
            `SELECT COALESCE(p.title, oi.title) AS title,
                    SUM(oi.quantity)::int AS quantity,
                    SUM(FLOOR((oi.price / 100.0) * (100 - oi.discount)) * oi.quantity)::int AS revenue
             FROM order_items oi
             JOIN orders o ON o.id = oi.order_id AND o.status <> 'cancelled'
             LEFT JOIN products p ON p.id = oi.product_id
             GROUP BY COALESCE(p.title, oi.title)
             ORDER BY quantity DESC, title ASC
             LIMIT 5`
        ),
        query(
            `SELECT o.id AS _id, o.customer_name, o.total, o.status,
                    o.created_at AS "createdAt",
                    (SELECT COALESCE(SUM(oi.quantity), 0)::int FROM order_items oi WHERE oi.order_id = o.id) AS items_count
             FROM orders o
             ORDER BY o.created_at DESC, o.id DESC
             LIMIT 5`
        ),
        // Продажи по дням за последние 14 дней (без отменённых заказов), с нулями для дней без заказов
        query(
            `WITH days AS (
                SELECT generate_series(CURRENT_DATE - INTERVAL '13 days', CURRENT_DATE, INTERVAL '1 day')::date AS day
             )
             SELECT to_char(days.day, 'YYYY-MM-DD') AS date,
                    COALESCE(SUM(o.total), 0)::int AS revenue,
                    COUNT(o.id)::int AS orders
             FROM days
             LEFT JOIN orders o ON o.created_at::date = days.day AND o.status <> 'cancelled'
             GROUP BY days.day
             ORDER BY days.day`
        ),
        // Распределение продаж по категориям товаров (выручка и проданные штуки)
        query(
            `SELECT COALESCE(c.name, 'Без категории') AS name,
                    COALESCE(c.title, 'other') AS title,
                    COALESCE(SUM(oi.quantity), 0)::int AS quantity,
                    COALESCE(SUM(FLOOR((oi.price / 100.0) * (100 - oi.discount)) * oi.quantity), 0)::int AS revenue
             FROM order_items oi
             JOIN orders o ON o.id = oi.order_id AND o.status <> 'cancelled'
             LEFT JOIN products p ON p.id = oi.product_id
             LEFT JOIN categories c ON c.id = p.category_id
             GROUP BY c.id, c.title, c.name
             ORDER BY revenue DESC, name ASC`
        )
    ])

    const ordersByStatus = { new: 0, processing: 0, done: 0, cancelled: 0 }
    for (const row of ordersByStatusRes.rows) {
        ordersByStatus[row.status] = row.count
    }
    const ordersTotal = Object.values(ordersByStatus).reduce((sum, count) => sum + count, 0)

    const revenue = ordersSummaryRes.rows[0].revenue
    const activeOrders = ordersSummaryRes.rows[0].active_orders
    const averageOrder = activeOrders > 0 ? Math.round(revenue / activeOrders) : 0

    const products = productsRes.rows[0]
    const lowStock = lowStockRes.rows

    // Воронка по текущим статусам: оформлено → в обработке (включая выполненные) → выполнено; отменённые отдельно
    const statusFunnel = {
        created: ordersTotal,
        processing: ordersByStatus.processing + ordersByStatus.done,
        done: ordersByStatus.done,
        cancelled: ordersByStatus.cancelled
    }

    return {
        revenue,
        average_order: averageOrder,
        active_orders_count: activeOrders,
        orders_total: ordersTotal,
        orders_by_status: ordersByStatus,
        status_funnel: statusFunnel,
        sales_by_day: salesByDayRes.rows,
        sales_by_category: salesByCategoryRes.rows,
        users_count: usersRes.rows[0].count,
        products_count: products.total,
        out_of_stock_count: products.out_of_stock,
        low_stock_count: products.low_stock,
        low_stock: lowStock,
        low_stock_threshold: LOW_STOCK_THRESHOLD,
        reviews_count: reviewsRes.rows[0].count,
        rating_average: reviewsRes.rows[0].average,
        top_products: topProductsRes.rows,
        recent_orders: recentOrdersRes.rows
    }
}

module.exports = { getDashboard }
