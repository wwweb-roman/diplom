import styled from "styled-components"
import { useSelector } from "react-redux"
import { Loader } from "../Loader/Loader"
import { RatingStars } from "../RatingStars/RatingStars"
import { selectorAdminData } from "../../selectors"
import { formatPrice } from "../../utils"

const STATUS_LABELS = {
    new: "Новый",
    processing: "В обработке",
    done: "Выполнен",
    cancelled: "Отменён"
}

const formatDate = (value) => new Date(value).toLocaleString("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
})

const formatShortDate = (value) => {
    const [, month, day] = String(value).split("-")
    return month && day ? `${day}.${month}` : String(value)
}

const pluralizeOrders = (count) => {
    const mod10 = count % 10
    const mod100 = count % 100
    if (mod10 === 1 && mod100 !== 11) return "заказ"
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "заказа"
    return "заказов"
}

const formatLongDate = (value) => new Date(`${value}T00:00:00`).toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "long"
})

// Компактные подписи оси Y: 0 ₽, 5 тыс. ₽, 2 млн ₽
const formatCompactPrice = (value) => {
    if (value >= 1000000) return `${Number((value / 1000000).toFixed(1))} млн ₽`
    if (value >= 1000) return `${Number((value / 1000).toFixed(1))} тыс. ₽`
    return `${Math.round(value)} ₽`
}

const SALES_CHART_WIDTH = 720
const SALES_CHART_HEIGHT = 220
const SALES_CHART_PADDING = { top: 18, right: 18, bottom: 30, left: 64 }
const SALES_GRID_STEPS = [0, 0.25, 0.5, 0.75, 1]

// Геометрия линейного графика продаж: точки, линия, область и подписи осей
const buildSalesChart = (data = []) => {
    const width = SALES_CHART_WIDTH
    const height = SALES_CHART_HEIGHT
    const { top, right, bottom, left } = SALES_CHART_PADDING
    const innerWidth = width - left - right
    const innerHeight = height - top - bottom
    const baseY = top + innerHeight

    const maxRevenue = Math.max(0, ...data.map((day) => Number(day.revenue) || 0))
    const magnitude = 10 ** Math.floor(Math.log10(maxRevenue || 1))
    const normalized = (maxRevenue || 1) / magnitude
    const niceStep = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10
    const yMax = niceStep * magnitude

    const points = data.map((day, index) => {
        const x = data.length > 1
            ? left + (index / (data.length - 1)) * innerWidth
            : left + innerWidth / 2
        const y = baseY - ((Number(day.revenue) || 0) / yMax) * innerHeight
        return { ...day, x, y }
    })

    const linePath = points.map((point, index) => `${index === 0 ? "M" : "L"} ${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join(" ")
    const areaPath = points.length > 0
        ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${baseY} L ${points[0].x.toFixed(1)} ${baseY} Z`
        : ""

    const gridLines = SALES_GRID_STEPS.map((ratio) => ({
        ratio,
        y: baseY - ratio * innerHeight,
        label: formatCompactPrice(yMax * ratio)
    }))

    const lastIndex = data.length - 1
    const xLabels = points
        .map((point, index) => ({ index, x: point.x, label: formatShortDate(point.date) }))
        .filter(({ index }) => index === 0 || index === lastIndex || (index % 4 === 0 && lastIndex - index > 2))

    return { width, height, baseY, left, right, points, linePath, areaPath, gridLines, xLabels }
}

const AdminDashboardContainer = ({ className, onOpenSection }) => {
    const dashboard = useSelector(selectorAdminData)

    if (!dashboard || typeof dashboard !== "object" || Array.isArray(dashboard)) {
        return <Loader />
    }

    const { orders_by_status: statuses } = dashboard
    const inWork = statuses.new + statuses.processing
    const salesByDay = Array.isArray(dashboard.sales_by_day) ? dashboard.sales_by_day : []
    const salesByCategory = Array.isArray(dashboard.sales_by_category) ? dashboard.sales_by_category : []
    const funnel = dashboard.status_funnel || { created: 0, processing: 0, done: 0, cancelled: 0 }

    const periodRevenue = salesByDay.reduce((sum, day) => sum + (Number(day.revenue) || 0), 0)
    const categoryRevenue = salesByCategory.reduce((sum, category) => sum + (Number(category.revenue) || 0), 0)
    const chart = buildSalesChart(salesByDay)
    const funnelStages = [
        { key: "created", label: "Оформлено", value: funnel.created, tone: "created" },
        { key: "processing", label: "В обработке", value: funnel.processing, tone: "processing" },
        { key: "done", label: "Выполнено", value: funnel.done, tone: "done" },
        { key: "cancelled", label: "Отменено", value: funnel.cancelled, tone: "cancelled" }
    ]

    return (
        <div className={className}>
            <div className="section-head">
                <h2>Обзор магазина</h2>
            </div>

            <div className="stats-grid">
                <article className="stat-card">
                    <p className="stat-label">Выручка</p>
                    <p className="stat-value">{formatPrice(dashboard.revenue)}</p>
                    <p className="stat-note">без отменённых заказов</p>
                </article>

                <article className="stat-card">
                    <p className="stat-label">Заказы</p>
                    <p className="stat-value">{dashboard.orders_total}</p>
                    <p className="stat-note">в работе: {inWork}, отменено: {statuses.cancelled}</p>
                </article>

                <article className="stat-card">
                    <p className="stat-label">Средний чек</p>
                    <p className="stat-value">{formatPrice(dashboard.average_order)}</p>
                    <p className="stat-note">по неотменённым заказам</p>
                </article>

                <article className="stat-card">
                    <p className="stat-label">Товары</p>
                    <p className="stat-value">{dashboard.products_count}</p>
                    <p className="stat-note">
                        нет в наличии: {dashboard.out_of_stock_count}, заканчиваются: {dashboard.low_stock_count}
                    </p>
                </article>

                <article className="stat-card">
                    <p className="stat-label">Пользователи</p>
                    <p className="stat-value">{dashboard.users_count}</p>
                    <p className="stat-note">зарегистрированных аккаунтов</p>
                </article>

                <article className="stat-card">
                    <p className="stat-label">Отзывы</p>
                    <p className="stat-value">{dashboard.reviews_count}</p>
                    <p className="stat-note">
                        {dashboard.reviews_count > 0 ? (
                            <>
                                средний рейтинг
                                <RatingStars rating={dashboard.rating_average} size={13} />
                                {Number(dashboard.rating_average).toFixed(1)}
                            </>
                        ) : "пока нет отзывов"}
                    </p>
                </article>
            </div>

            <section className="panel analytics-panel">
                <div className="panel-head">
                    <h3>Продажи по дням</h3>
                    <span className="analytics-total">14 дней · {formatPrice(periodRevenue)}</span>
                </div>

                {periodRevenue === 0 ? (
                    <p className="panel-empty">Продаж пока нет — график появится после первых заказов.</p>
                ) : (
                    <div className="sales-chart-wrap">
                        <svg
                            className="sales-chart"
                            viewBox={`0 0 ${chart.width} ${chart.height}`}
                            role="img"
                            aria-label="График продаж по дням"
                        >
                            <defs>
                                <linearGradient id="sales-area-gradient" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="0%" stopColor="#0e5c44" stopOpacity="0.24" />
                                    <stop offset="100%" stopColor="#0e5c44" stopOpacity="0.02" />
                                </linearGradient>
                            </defs>

                            {chart.gridLines.map((line) => (
                                <g key={line.ratio}>
                                    <line
                                        className="chart-grid"
                                        x1={chart.left}
                                        x2={chart.width - chart.right}
                                        y1={line.y}
                                        y2={line.y}
                                    />
                                    <text className="chart-label" x={chart.left - 10} y={line.y + 4} textAnchor="end">
                                        {line.label}
                                    </text>
                                </g>
                            ))}

                            <path className="chart-area" d={chart.areaPath} fill="url(#sales-area-gradient)" />
                            <path className="chart-line" d={chart.linePath} />

                            {chart.points.map((point) => (
                                <circle className="chart-dot" key={point.date} cx={point.x} cy={point.y} r="3.6">
                                    <title>
                                        {`${formatLongDate(point.date)}: ${formatPrice(point.revenue)} · ${point.orders} ${pluralizeOrders(point.orders)}`}
                                    </title>
                                </circle>
                            ))}

                            {chart.xLabels.map((label) => (
                                <text
                                    className="chart-label"
                                    key={label.index}
                                    x={label.x}
                                    y={chart.height - 8}
                                    textAnchor="middle"
                                >
                                    {label.label}
                                </text>
                            ))}
                        </svg>
                    </div>
                )}
            </section>

            <div className="analytics-grid">
                <section className="panel">
                    <div className="panel-head">
                        <h3>Продажи по категориям</h3>
                        {categoryRevenue > 0 && <span className="analytics-total">{formatPrice(categoryRevenue)}</span>}
                    </div>

                    {salesByCategory.length === 0 ? (
                        <p className="panel-empty">Распределение появится после первых заказов.</p>
                    ) : (
                        <ul className="category-list">
                            {salesByCategory.map((category) => {
                                const percent = categoryRevenue > 0
                                    ? Math.round((category.revenue / categoryRevenue) * 100)
                                    : 0
                                return (
                                    <li key={category.title} data-category={category.title}>
                                        <div className="bar-row">
                                            <span className="bar-label">{category.name}</span>
                                            <span className="bar-value">{formatPrice(category.revenue)}</span>
                                        </div>
                                        <div className="bar-track" aria-hidden="true">
                                            <span
                                                className="bar-fill category-bar"
                                                style={{ width: `${category.revenue > 0 ? Math.max(percent, 2) : 0}%` }}
                                            />
                                        </div>
                                        <p className="bar-note">{category.quantity} шт. · {percent}% выручки</p>
                                    </li>
                                )
                            })}
                        </ul>
                    )}
                </section>

                <section className="panel">
                    <div className="panel-head">
                        <h3>Воронка статусов заказов</h3>
                    </div>

                    {funnel.created === 0 ? (
                        <p className="panel-empty">Заказов пока нет — воронка появится после первых заказов.</p>
                    ) : (
                        <ul className="funnel-list" aria-label="Воронка статусов заказов">
                            {funnelStages.map((stage) => {
                                const percent = funnel.created > 0 ? Math.round((stage.value / funnel.created) * 100) : 0
                                return (
                                    <li className={`funnel-row tone-${stage.tone}`} key={stage.key} data-stage={stage.key}>
                                        <div className="bar-row">
                                            <span className="bar-label">{stage.label}</span>
                                            <span className="bar-value funnel-value">{stage.value}</span>
                                        </div>
                                        <div className="bar-track" aria-hidden="true">
                                            <span
                                                className="bar-fill funnel-bar"
                                                style={{ width: `${stage.value > 0 ? Math.max(percent, 4) : 0}%` }}
                                            />
                                        </div>
                                        <p className="bar-note">{percent}% от всех заказов</p>
                                    </li>
                                )
                            })}
                        </ul>
                    )}
                </section>
            </div>

            <div className="panels">
                <section className="panel">
                    <div className="panel-head">
                        <h3>Топ продаж</h3>
                    </div>

                    {dashboard.top_products.length === 0 ? (
                        <p className="panel-empty">Продаж пока нет — статистика появится после первых заказов.</p>
                    ) : (
                        <ol className="top-list">
                            {dashboard.top_products.map((product, index) => (
                                <li key={`${product.title}-${index}`}>
                                    <span className="rank">{index + 1}</span>
                                    <div className="top-info">
                                        <p className="top-title">{product.title}</p>
                                        <p className="top-meta">продано {product.quantity} шт.</p>
                                    </div>
                                    <span className="top-revenue">{formatPrice(product.revenue)}</span>
                                </li>
                            ))}
                        </ol>
                    )}
                </section>

                <section className="panel">
                    <div className="panel-head">
                        <h3>Заканчиваются на складе</h3>
                        <button type="button" className="link-btn" onClick={() => onOpenSection("products")}>
                            Все товары
                        </button>
                    </div>

                    {dashboard.low_stock.length === 0 ? (
                        <p className="panel-empty">Все товары в наличии.</p>
                    ) : (
                        <ul className="stock-list">
                            {dashboard.low_stock.map(product => (
                                <li key={product._id}>
                                    <p className="stock-title">{product.title}</p>
                                    <span className={product.count === 0 ? "stock-badge out" : "stock-badge"}>
                                        {product.count === 0 ? "нет в наличии" : `${product.count} шт.`}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            </div>

            <section className="panel">
                <div className="panel-head">
                    <h3>Последние заказы</h3>
                    <button type="button" className="link-btn" onClick={() => onOpenSection("orders")}>
                        Все заказы
                    </button>
                </div>

                {dashboard.recent_orders.length === 0 ? (
                    <p className="panel-empty">Заказов пока нет.</p>
                ) : (
                    <div className="recent-list">
                        {dashboard.recent_orders.map(order => (
                            <div className="recent-row" key={order._id}>
                                <p className="recent-number">Заказ №{order._id}</p>
                                <p className="recent-date">{formatDate(order.createdAt)}</p>
                                <p className="recent-customer">{order.customer_name || "—"}</p>
                                <p className={`recent-status status-${order.status}`}>
                                    {STATUS_LABELS[order.status] || order.status}
                                </p>
                                <p className="recent-total">{formatPrice(order.total)}</p>
                            </div>
                        ))}
                    </div>
                )}
            </section>
        </div>
    )
}

export const AdminDashboard = styled(AdminDashboardContainer)`
    display: flex;
    flex-direction: column;
    gap: 18px;

    .section-head h2 {
        font-size: 22px;
        font-weight: 700;
        letter-spacing: -0.01em;
    }

    .stats-grid {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 14px;
    }

    .stat-card {
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding: 18px 20px;
        background-color: var(--surface);
        border: 1px solid var(--border);
        border-radius: var(--radius-lg);
        min-width: 0;
    }

    .stat-label {
        font-size: 13px;
        color: var(--muted);
    }

    .stat-value {
        font-size: 28px;
        font-weight: 800;
        letter-spacing: -0.02em;
        line-height: 1.15;
        font-variant-numeric: tabular-nums;
        overflow-wrap: anywhere;
    }

    .stat-note {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 4px 6px;
        font-size: 13px;
        line-height: 1.4;
        color: var(--muted);
    }

    .analytics-total {
        font-size: 13px;
        font-weight: 600;
        color: var(--muted);
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
    }

    .sales-chart-wrap {
        width: 100%;
        overflow: hidden;
    }

    .sales-chart {
        display: block;
        width: 100%;
        height: auto;
        overflow: visible;
    }

    .chart-grid {
        stroke: var(--border);
        stroke-width: 1;
        stroke-dasharray: 4 4;
    }

    .chart-label {
        fill: var(--muted);
        font-family: inherit;
        font-size: 11px;
        font-variant-numeric: tabular-nums;
    }

    .chart-area {
        pointer-events: none;
    }

    .chart-line {
        fill: none;
        stroke: var(--accent);
        stroke-width: 2.5;
        stroke-linecap: round;
        stroke-linejoin: round;
    }

    .chart-dot {
        fill: var(--accent);
        stroke: #fff;
        stroke-width: 1.6;
        transition: r 0.15s ease;
    }

    .chart-dot:hover {
        r: 5px;
    }

    .analytics-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 16px;
        align-items: start;
    }

    .category-list,
    .funnel-list {
        list-style: none;
        display: flex;
        flex-direction: column;
        gap: 14px;
    }

    .category-list li,
    .funnel-list li {
        display: flex;
        flex-direction: column;
        gap: 5px;
        min-width: 0;
    }

    .bar-row {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 10px;
        font-size: 14px;
    }

    .bar-label {
        font-weight: 500;
        line-height: 1.35;
        overflow-wrap: anywhere;
    }

    .bar-value {
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
    }

    .bar-track {
        width: 100%;
        height: 10px;
        border-radius: 999px;
        background-color: var(--surface-muted);
        overflow: hidden;
    }

    .bar-fill {
        display: block;
        height: 100%;
        border-radius: 999px;
        background-color: var(--accent);
        transition: width 0.3s ease;
    }

    .funnel-row.tone-processing .funnel-bar {
        background-color: #d99a00;
    }

    .funnel-row.tone-done .funnel-bar {
        background-color: #2e8b57;
    }

    .funnel-row.tone-cancelled .funnel-bar {
        background-color: var(--danger);
    }

    .bar-note {
        font-size: 12px;
        line-height: 1.35;
        color: var(--muted);
        font-variant-numeric: tabular-nums;
    }

    .panels {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 16px;
        align-items: start;
    }

    .panel {
        display: flex;
        flex-direction: column;
        gap: 14px;
        padding: 20px 22px;
        background-color: var(--surface);
        border: 1px solid var(--border);
        border-radius: var(--radius-lg);
        min-width: 0;
    }

    .panel-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
    }

    .panel-head h3 {
        font-size: 16px;
        font-weight: 700;
    }

    .panel-empty {
        font-size: 14px;
        line-height: 1.5;
        color: var(--muted);
    }

    .link-btn {
        color: var(--accent);
        font-size: 13px;
        font-weight: 600;
        white-space: nowrap;
        cursor: pointer;
    }

    .link-btn:hover {
        text-decoration: underline;
    }

    .top-list {
        list-style: none;
        display: flex;
        flex-direction: column;
        gap: 10px;
    }

    .top-list li {
        display: flex;
        align-items: center;
        gap: 12px;
    }

    .rank {
        width: 26px;
        height: 26px;
        flex-shrink: 0;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border-radius: 8px;
        background-color: var(--accent-tint);
        color: var(--accent);
        font-size: 13px;
        font-weight: 700;
    }

    .top-info {
        flex: 1;
        min-width: 0;
    }

    .top-title {
        font-size: 14px;
        font-weight: 500;
        line-height: 1.35;
        overflow-wrap: anywhere;
    }

    .top-meta {
        font-size: 12px;
        color: var(--muted);
    }

    .top-revenue {
        font-size: 14px;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
    }

    .stock-list {
        list-style: none;
        display: flex;
        flex-direction: column;
        gap: 10px;
    }

    .stock-list li {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
    }

    .stock-title {
        font-size: 14px;
        line-height: 1.35;
        overflow-wrap: anywhere;
    }

    .stock-badge {
        padding: 3px 10px;
        border-radius: 999px;
        font-size: 12px;
        font-weight: 600;
        white-space: nowrap;
        background-color: #fff3c4;
        color: #6b5300;
    }

    .stock-badge.out {
        background-color: var(--danger-tint);
        color: var(--danger);
    }

    .recent-list {
        display: flex;
        flex-direction: column;
    }

    .recent-row {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 6px 14px;
        padding: 10px 0;
        border-bottom: 1px solid var(--border);
        font-size: 14px;
    }

    .recent-row:first-child {
        padding-top: 0;
    }

    .recent-row:last-child {
        padding-bottom: 0;
        border-bottom: 0;
    }

    .recent-number {
        font-weight: 600;
        white-space: nowrap;
    }

    .recent-date {
        font-size: 13px;
        color: var(--muted);
        white-space: nowrap;
    }

    .recent-customer {
        flex: 1;
        min-width: 120px;
        color: var(--muted);
        overflow-wrap: anywhere;
    }

    .recent-status {
        padding: 3px 10px;
        border-radius: 999px;
        font-size: 12px;
        font-weight: 600;
        white-space: nowrap;
        background-color: var(--accent-tint);
        color: var(--accent);
    }

    .status-processing {
        background-color: #fff3c4;
        color: #6b5300;
    }

    .status-done {
        background-color: #e4f3e7;
        color: #1e6b3a;
    }

    .status-cancelled {
        background-color: var(--danger-tint);
        color: var(--danger);
    }

    .recent-total {
        margin-left: auto;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
    }

    @media (max-width: 1000px) {
        .stats-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
        }

        .panels,
        .analytics-grid {
            grid-template-columns: 1fr;
        }
    }

    @media (max-width: 640px) {
        .stats-grid {
            grid-template-columns: 1fr;
        }

        .panel {
            padding: 16px;
        }

        .stat-value {
            font-size: 24px;
        }

        .chart-label {
            font-size: 12px;
        }
    }
`
