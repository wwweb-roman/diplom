# Интернет-магазин (дипломный проект)

[![CI](https://github.com/wwweb-roman/diplom/actions/workflows/ci.yml/badge.svg?branch=master)](https://github.com/wwweb-roman/diplom/actions/workflows/ci.yml)

Fullstack-приложение: витрина товаров с поиском, фильтрами, сортировкой, пагинацией, корзиной и админ-панелью.

- **backend** — Node.js, Express 5, PostgreSQL (`pg`), JWT в httpOnly-cookie, bcrypt
- **frontend** — React 19, Vite, Redux, styled-components, react-hook-form + yup

## Требования

- Node.js 22+ (в CI используется Node 22)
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
Создаются три пользователя: администратор **admin / admin123** (для входа в `/admin`), покупатели **demo / demo123** и **anna / anna123**, несколько демо-отзывов с оценками, два избранных товара у покупателя `demo` и четыре промокода: **SALE10** (10% без ограничений), **HIT20** (20% от 5 000 ₽, не более 3 использований), **SPRING15** (15%, срок истёк) и **OLD5** (5%, выключен).

### 3. Frontend

```bash
cd frontend
npm install
npm run dev              # http://localhost:5173
```

## Каталог: фильтры и сортировки

`GET /products` поддерживает параметры:

- `limit_page`, `page` — пагинация (лимит 1–100, по умолчанию 5);
- `query_text` — поиск по названию и описанию;
- `selected_category` — категория (slug или русское название, `all` — все);
- `price_min`, `price_max` — диапазон цены включительно (перепутанные границы меняются местами);
- `color` — значения характеристики «Цвет» через запятую (например, `чёрный,белый`);
- `in_stock=1` — только товары в наличии, `discounted=1` — только со скидкой, `rating_min=4` — средний рейтинг не ниже указанного;
- `sort` — `popular` (по продажам среди неотменённых заказов), `rating` (по рейтингу), `new` (новинки), `price_asc`, `price_desc`, `discount` (по размеру скидки). Старый `price_find=more|cheaper` продолжает работать.

`GET /products/facets` с теми же фильтрами возвращает счётчики для панели фильтров: категории, цвета, минимальную/максимальную цену, количество товаров в наличии и отсутствующих, со скидкой и без, с рейтингом 4+. Каждый фасет считает счётчики без учёта собственного фильтра, чтобы было видно, сколько товаров останется при выборе другого значения.

Фасет «Цвет» строится по характеристике `Цвет` в `specs` товара — если изменить её в админке, счётчики и фильтр обновятся автоматически.

## Онлайн-оплата и ЮKassa

Онлайн-оплата работает в двух режимах:

- **Эмулятор (по умолчанию, без ключей).** Страница `/pay/:paymentId` показывает форму тестовой карты: `4242 4242 4242 4242` — успех, `4000 0000 0000 0002` — отказ банка. Подходит для демонстрации и тестов.
- **ЮKassa.** Если в `backend/.env` заданы `YOOKASSA_SHOP_ID` и `YOOKASSA_SECRET_KEY`, новые онлайн-платежи создаются через API ЮKassa (`POST /v3/payments` с `confirmation.type = redirect`), а `POST /payments/:id/pay` (эмулятор) для них отключён. Страница оплаты показывает кнопку **«Перейти к оплате»** на защищённую форму ЮKassa и кнопку **«Проверить статус»**.

Подключение тестового магазина ЮKassa:

1. Создайте тестовый магазин в личном кабинете ЮKassa и возьмите `shopId` и секретный ключ.
2. Пропишите в `backend/.env`:
   ```
   YOOKASSA_SHOP_ID=...
   YOOKASSA_SECRET_KEY=...
   CLIENT_URL=http://localhost:5173
   ```
   (при необходимости `YOOKASSA_API_URL` — по умолчанию `https://api.yookassa.ru/v3`).
3. Перезапустите backend. После оплаты ЮKassa вернёт пользователя на `CLIENT_URL/pay/:paymentId`; статус подтягивается из API ЮKassa при открытии страницы платежа (`GET /payments/:id`) и по кнопке «Проверить статус».
4. Для боевого режима укажите в личном кабинете ЮKassa HTTP-уведомления на `https://<домен>/payments/webhook/yookassa` (события `payment.succeeded`, `payment.canceled`). Подпись не используется: подлинность уведомления подтверждается запросом платежа к API ЮKassa и сверкой `metadata.order_id`.
5. Отмена оплаченного заказа делает возврат через `POST /v3/refunds`, отмена неоплаченного — `POST /v3/payments/{id}/cancel`; если возврат в ЮKassa не прошёл, отмена заказа откатывается. В production также понадобятся HTTPS-домен и фискализация (чеки).

## Тесты и CI

### Backend — API-тесты

```bash
cd backend
npm test
```

Интеграционные тесты на встроенном `node:test` поднимают приложение на случайном порту и проверяют API целиком: авторизацию и сессии, профиль, каталог (поиск, фасетные фильтры, сортировки, пагинация), отзывы, корзину, избранное, оформление заказов, повтор заказа, промокоды, онлайн-оплату (эмулятор шлюза, webhook и интеграцию ЮKassa через stub API), админку и дашборд.

Тесты работают с отдельной базой `<имя_базы>_test` (например, `diplom_test`): при первом запуске она создаётся автоматически, схема применяется из `backend/db/schema.sql`, а перед группами тестов база перезаполняется демо-данными. Основная база из `.env` не затрагивается. Для готовой тестовой базы (например, в CI) можно задать `TEST_DATABASE_URL`.

### Frontend — модульные и компонентные тесты

```bash
cd frontend
npm test          # однократный прогон (Vitest + Testing Library + jsdom)
npm run test:watch
npm run lint      # ESLint
npm run build     # production-сборка
```

Покрыты утилиты (цены, скидки, доставка), Redux-редьюсер, компоненты `RatingStars`, `Pagination`, `Panel` (шапка), `SectionSorted`, `CatalogFilters`, `CatalogActiveFilters`, страницы входа/регистрации, оплаты, заказов и оформления заказа с валидацией и моками API.

### CI

Workflow `.github/workflows/ci.yml` запускается на каждый push в `master` и pull request:

- **backend** — PostgreSQL-сервис, `npm ci`, `npm test`;
- **frontend** — `npm ci`, `npm run lint`, `npm test`, `npm run build`.

## Структура базы данных

Схема — в `backend/db/schema.sql`:

| Таблица | Назначение |
|---|---|
| `users` | пользователи: `login` уникален, пароль хранится как bcrypt-хеш, `role` — 0 админ / 1 модератор / 2 пользователь |
| `categories` | категории товаров: `title` (уникальный slug) и `name` (отображаемое имя) |
| `products` | товары: цена, остаток, скидка (0–100), описание, характеристики (`specs` — JSONB-массив `{ name, value }`), ссылка на категорию (`ON DELETE RESTRICT`) |
| `baskets` | корзина, одна на пользователя (`user_id` уникален, `ON DELETE CASCADE`) |
| `basket_items` | позиции корзины: уникальная пара (корзина, товар), количество ≥ 1 |
| `orders` | заказы: статус, сумма с доставкой, контакты получателя (`customer_name`, `phone`), доставка (`delivery_method`: `pickup`/`courier`, `delivery_cost`, `city`, `address`), оплата (`payment_method`: `online`/`card`/`cash`, статус оплаты `payment_status`: `unpaid`/`pending`/`paid`/`refunded`, `paid_at`), комментарий, применённый промокод (`promo_code` и сумма скидки `promo_discount`) |
| `order_items` | позиции заказа: снимок названия, цены и скидки на момент покупки, количество |
| `payments` | попытки онлайн-оплаты: заказ, сумма, статус (`pending`/`succeeded`/`failed`/`refunded`), провайдер (`mock` или `yookassa`), внешний id платежа, ссылка на форму оплаты (`confirmation_url`), последние 4 цифры карты, причина отказа |
| `promo_codes` | промокоды: уникальный код, скидка 1–100% на сумму товаров, минимальная сумма заказа, лимит использований (`max_uses` / `used_count`), активность и срок действия (`expires_at`) |
| `reviews` | отзывы и рейтинг: оценка 1–5, текст, автор (`author_name` сохраняется при удалении пользователя), один отзыв на пользователя и товар |
| `favorites` | избранные товары: пара (пользователь, товар), каскадное удаление вместе с пользователем или товаром |

Идентификаторы — целые числа (`SERIAL`). API возвращает их в поле `_id` для совместимости с фронтендом.
