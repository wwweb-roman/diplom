# AstraMarket — иконки

Набор векторных (SVG) и растровых (PNG) иконок для интернет-магазина **AstraMarket**.
Концепция: сумка покупателя + четырёхлучевая звезда Astra (золотая `#FFD447`) на фирменном зелёном `#0E5C44`.

Превью всех концептов: `astramarket-icons-preview.png`.

## Варианты

| Файл | Назначение |
|---|---|
| `astramarket-icon-emerald.svg` / `.png` (1024×1024) | Основная иконка: глубокий зелёный, белая сумка, жёлтая звезда |
| `astramarket-icon-dark.svg` / `.png` (1024×1024) | Тёмная премиальная: полночный фон, орбита, золотая звезда |
| `astramarket-icon-light.svg` / `.png` (1024×1024) | Светлая: кремовый фон, зелёная сумка, жёлтая звезда |
| `astramarket-icon-512.png`, `astramarket-icon-emerald-512.png` | Основная иконка для RuStore / магазинов приложений: 512×512, 129,9 КБ |
| `astramarket-icon-dark-512.png` | Тёмный концепт для стора: 512×512, 152 КБ |
| `astramarket-icon-light-512.png` | Светлый концепт для стора: 512×512, 101,5 КБ |
| `astramarket-icon-192.png`, `astramarket-icon-180.png` | PWA / apple-touch-icon |
| `astramarket-icon-48.png` | Небольшая иконка для интерфейсов |
| `astramarket-favicon.svg`, `astramarket-favicon-32.png`, `astramarket-favicon-64.png` | Favicon сайта |
| `astramarket-icons-preview.png` | Общее превью трёх концептов |

## Палитра

- зелёный основной: `#0E5C44` (градиент `#186E54 → #0A4634`)
- тёмный фон: `#0B1B2A` (градиент `#102C40 → #06111A`)
- светлый фон: `#F4F6F3`
- акцент/звезда: `#FFD447` (градиент `#FFE27A → #FFD447`)
- белый: `#FFFFFF`

Все SVG самодостаточны (без внешних шрифтов и картинок), PNG сгенерированы из SVG в 1024/512/192/180/64/48/32 px.

## Требования к иконке для RuStore

Иконка для загрузки в магазин: **до 1 МБ, пропорции 1:1, сторона от 32 до 512 px**.
- Для RuStore используйте `astramarket-icon-512.png` (или `astramarket-icon-emerald-512.png` / `-dark-512.png` / `-light-512.png`): все **512×512 px, 1:1, 101–152 КБ (< 1 МБ)**.
- Favicon `astramarket-favicon-32.png` и `astramarket-favicon-64.png` тоже соответствуют лимитам (1:1, 32–64 px).
- PNG 1024×1024 — исходники для печати/превью, для загрузки в RuStore не используются (сторона больше 512 px).
