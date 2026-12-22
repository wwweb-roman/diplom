# Интернет-магазин (дипломный проект)

Fullstack-приложение: витрина товаров с поиском, фильтрами, сортировкой, пагинацией, корзиной и админ-панелью.

- **backend** — Node.js, Express 5, PostgreSQL (`pg`), JWT в httpOnly-cookie, bcrypt
- **frontend** — React 19, Vite, Redux, styled-components, react-hook-form + yup

## Требования

- Node.js 20+
- PostgreSQL 14+

## Запуск

### 1. База данных

Создайте базу (по умолчанию используется `postgres://postgres:123@localhost:5436/diplom`):

```sql
CREATE DATABASE diplom;
```

### 2. Backend

```bash
cd backend
npm install
cp .env.example .env     # при необходимости поправьте DATABASE_URL
npm run db:init          # создаёт таблицы (backend/db/schema.sql)
npm run db:seed          # заполняет демо-данными из backend/db/seed-data.json
npm start                # http://localhost:3000
```

`db:seed` очищает таблицы и загружает демо-каталог из `backend/db/seed-data.json`: 4 категории и 12 товаров (иллюстрации лежат в `frontend/public/products`).
Создаются три пользователя: администратор **admin / admin123** (для входа в `/admin`), покупатели **demo / demo123** и **anna / anna123**, несколько демо-отзывов с оценками и два избранных товара у покупателя `demo`.

### 3. Frontend

```bash
cd frontend
npm install
npm run dev              # http://localhost:5173
```

## Структура базы данных

Схема — в `backend/db/schema.sql`:

| Таблица | Назначение |
|---|---|
| `users` | пользователи: `login` уникален, пароль хранится как bcrypt-хеш, `role` — 0 админ / 1 модератор / 2 пользователь |
| `categories` | категории товаров: `title` (уникальный slug) и `name` (отображаемое имя) |
| `products` | товары: цена, остаток, скидка (0–100), описание, характеристики (`specs` — JSONB-массив `{ name, value }`), ссылка на категорию (`ON DELETE RESTRICT`) |
| `baskets` | корзина, одна на пользователя (`user_id` уникален, `ON DELETE CASCADE`) |
| `basket_items` | позиции корзины: уникальная пара (корзина, товар), количество ≥ 1 |
| `orders` | заказы: статус, сумма с доставкой, контакты получателя (`customer_name`, `phone`), доставка (`delivery_method`: `pickup`/`courier`, `delivery_cost`, `city`, `address`), оплата (`payment_method`: `card`/`cash`), комментарий |
| `order_items` | позиции заказа: снимок названия, цены и скидки на момент покупки, количество |
| `reviews` | отзывы и рейтинг: оценка 1–5, текст, автор (`author_name` сохраняется при удалении пользователя), один отзыв на пользователя и товар |
| `favorites` | избранные товары: пара (пользователь, товар), каскадное удаление вместе с пользователем или товаром |

Идентификаторы — целые числа (`SERIAL`). API возвращает их в поле `_id` для совместимости с фронтендом.
