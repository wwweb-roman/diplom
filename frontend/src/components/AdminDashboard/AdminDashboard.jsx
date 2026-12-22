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

const AdminDashboardContainer = ({ className, onOpenSection }) => {
    const dashboard = useSelector(selectorAdminData)

    if (!dashboard || typeof dashboard !== "object" || Array.isArray(dashboard)) {
        return <Loader />
    }

    const { orders_by_status: statuses } = dashboard
    const inWork = statuses.new + statuses.processing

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

        .panels {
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
    }
`
