import styled from "styled-components"

// Звёздный рейтинг: серая подложка и жёлтая заливка на ширину rating/5
const RatingStarsContainer = ({ className, rating = 0, size = 16 }) => {
    const percent = Math.max(0, Math.min(100, (Number(rating) / 5) * 100))

    return (
        <span
            className={className}
            role="img"
            aria-label={`Рейтинг ${rating} из 5`}
            style={{ "--size": `${size}px`, "--fill": `${percent}%` }}
        >
            <span className="stars-bg" aria-hidden="true">★★★★★</span>
            <span className="stars-fill" aria-hidden="true">★★★★★</span>
        </span>
    )
}

export const RatingStars = styled(RatingStarsContainer)`
    position: relative;
    display: inline-block;
    font-family: Arial, sans-serif;
    font-size: var(--size);
    line-height: 1;
    letter-spacing: 1px;
    white-space: nowrap;
    vertical-align: middle;

    .stars-bg {
        color: #d5ddd7;
    }

    .stars-fill {
        position: absolute;
        top: 0;
        left: 0;
        width: var(--fill);
        overflow: hidden;
        color: var(--star);
    }
`
