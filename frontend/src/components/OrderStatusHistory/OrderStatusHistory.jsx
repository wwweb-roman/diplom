import styled from "styled-components"

const STATUS_LABELS = {
    new: "Новый",
    processing: "В обработке",
    done: "Выполнен",
    cancelled: "Отменён"
}

const formatDateTime = (value) => new Date(value).toLocaleString("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
})

const OrderStatusHistoryContainer = ({ className, history = [] }) => {
    if (!Array.isArray(history) || history.length === 0) return null

    return (
        <div className={className}>
            <p className="history-title">История заказа</p>
            <ol className="history-list">
                {history.map((entry, index) => (
                    <li key={entry._id ?? index} className={`history-item history-${entry.status}`}>
                        <span className="history-dot" aria-hidden="true" />
                        <div className="history-body">
                            <p className="history-status">{STATUS_LABELS[entry.status] || entry.status}</p>
                            {entry.comment && <p className="history-comment">{entry.comment}</p>}
                            <p className="history-meta">
                                {formatDateTime(entry.createdAt)}
                                {entry.changed_by_name ? ` · ${entry.changed_by_name}` : ""}
                            </p>
                        </div>
                    </li>
                ))}
            </ol>
        </div>
    )
}

export const OrderStatusHistory = styled(OrderStatusHistoryContainer)`
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 12px 14px;
    border-radius: var(--radius-md);
    background-color: var(--surface-muted);

    .history-title {
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 0.04em;
        text-transform: uppercase;
        color: var(--muted);
    }

    .history-list {
        list-style: none;
        display: flex;
        flex-direction: column;
    }

    .history-item {
        position: relative;
        display: flex;
        align-items: flex-start;
        gap: 10px;
        padding-bottom: 10px;
    }

    .history-item:last-child {
        padding-bottom: 0;
    }

    .history-item:not(:last-child)::before {
        content: "";
        position: absolute;
        left: 4px;
        top: 13px;
        bottom: 0;
        width: 1px;
        background-color: var(--border-strong);
    }

    .history-dot {
        width: 9px;
        height: 9px;
        margin-top: 4px;
        flex-shrink: 0;
        border-radius: 50%;
        background-color: var(--muted);
    }

    .history-new .history-dot {
        background-color: var(--accent);
    }

    .history-processing .history-dot {
        background-color: var(--star);
    }

    .history-done .history-dot {
        background-color: #1e6b3a;
    }

    .history-cancelled .history-dot {
        background-color: var(--danger);
    }

    .history-body {
        display: flex;
        flex-direction: column;
        gap: 1px;
        min-width: 0;
    }

    .history-status {
        font-size: 13px;
        font-weight: 600;
        line-height: 1.35;
    }

    .history-comment {
        font-size: 13px;
        line-height: 1.4;
        color: var(--ink);
    }

    .history-meta {
        font-size: 12px;
        line-height: 1.4;
        color: var(--muted);
    }
`
