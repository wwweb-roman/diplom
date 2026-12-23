import styled from "styled-components"

const BADGE_LABELS = {
    hit: "Хит продаж",
    new: "Новинка"
}

const ProductBadgesContainer = ({ className, badges = [] }) => {
    const visible = (Array.isArray(badges) ? badges : []).filter(badge => BADGE_LABELS[badge])
    if (visible.length === 0) return null

    return (
        <div className={className}>
            {visible.map(badge => (
                <span key={badge} className={`badge badge-${badge}`}>{BADGE_LABELS[badge]}</span>
            ))}
        </div>
    )
}

export const ProductBadges = styled(ProductBadgesContainer)`
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;

    .badge {
        padding: 4px 10px;
        border-radius: 999px;
        font-size: 12px;
        font-weight: 700;
        line-height: 1.3;
        white-space: nowrap;
    }

    .badge-hit {
        background-color: var(--accent);
        color: #fff;
    }

    .badge-new {
        background-color: var(--surface);
        color: var(--ink);
        border: 1px solid var(--border-strong);
    }
`
