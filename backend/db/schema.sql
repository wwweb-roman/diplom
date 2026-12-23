-- Схема БД интернет-магазина (PostgreSQL)

CREATE TABLE IF NOT EXISTS users (
    id            SERIAL PRIMARY KEY,
    name          VARCHAR(100) NOT NULL,
    login         VARCHAR(50)  NOT NULL UNIQUE,
    email         VARCHAR(255),
    password_hash TEXT         NOT NULL,
    role          SMALLINT     NOT NULL DEFAULT 2 CHECK (role IN (0, 1, 2)),
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- E-mail для восстановления пароля и уведомлений; уникален без учёта регистра
ALTER TABLE users ADD COLUMN IF NOT EXISTS email VARCHAR(255);
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_lower ON users (LOWER(email)) WHERE email IS NOT NULL;

-- Одноразовые токены сброса пароля: в БД хранится только SHA-256 хеш токена
CREATE TABLE IF NOT EXISTS password_resets (
    id         SERIAL PRIMARY KEY,
    user_id    INTEGER     NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash VARCHAR(64) NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at    TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_password_resets_user_id ON password_resets (user_id);

CREATE TABLE IF NOT EXISTS categories (
    id    SERIAL PRIMARY KEY,
    title VARCHAR(50)  NOT NULL UNIQUE,
    name  VARCHAR(100) NOT NULL
);

CREATE TABLE IF NOT EXISTS products (
    id          SERIAL PRIMARY KEY,
    title       VARCHAR(200) NOT NULL,
    price       INTEGER      NOT NULL CHECK (price >= 0),
    image_url   TEXT         NOT NULL,
    count       INTEGER      NOT NULL DEFAULT 0 CHECK (count >= 0),
    category_id INTEGER      REFERENCES categories(id) ON DELETE RESTRICT,
    discount    SMALLINT     NOT NULL DEFAULT 0 CHECK (discount BETWEEN 0 AND 100),
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- Описание и характеристики товара (массив объектов { name, value }).
-- ALTER добавляет колонки и в уже существующую базу.
ALTER TABLE products ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT '';
ALTER TABLE products ADD COLUMN IF NOT EXISTS specs JSONB NOT NULL DEFAULT '[]'::jsonb;

CREATE INDEX IF NOT EXISTS idx_products_category_id ON products (category_id);
CREATE INDEX IF NOT EXISTS idx_products_price ON products (price);

-- Корзина: одна на пользователя
CREATE TABLE IF NOT EXISTS baskets (
    id         SERIAL PRIMARY KEY,
    user_id    INTEGER     NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Позиции корзины: товар может встречаться в корзине только один раз
CREATE TABLE IF NOT EXISTS basket_items (
    id             SERIAL PRIMARY KEY,
    basket_id      INTEGER NOT NULL REFERENCES baskets(id) ON DELETE CASCADE,
    product_id     INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    selected_count INTEGER NOT NULL DEFAULT 1 CHECK (selected_count >= 1),
    UNIQUE (basket_id, product_id)
);

-- Заказы: история покупок сохраняется независимо от изменения товаров и пользователей
CREATE TABLE IF NOT EXISTS orders (
    id              SERIAL PRIMARY KEY,
    user_id         INTEGER      REFERENCES users(id) ON DELETE SET NULL,
    status          VARCHAR(20)  NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'processing', 'done', 'cancelled')),
    total           INTEGER      NOT NULL CHECK (total >= 0),
    customer_name   VARCHAR(100) NOT NULL DEFAULT '',
    phone           VARCHAR(30)  NOT NULL DEFAULT '',
    delivery_method VARCHAR(20)  NOT NULL DEFAULT 'pickup',
    delivery_cost   INTEGER      NOT NULL DEFAULT 0,
    city            VARCHAR(100) NOT NULL DEFAULT '',
    address         TEXT         NOT NULL DEFAULT '',
    payment_method  VARCHAR(20)  NOT NULL DEFAULT 'card',
    comment         TEXT         NOT NULL DEFAULT '',
    promo_code      VARCHAR(50)  NOT NULL DEFAULT '',
    promo_discount  INTEGER      NOT NULL DEFAULT 0 CHECK (promo_discount >= 0),
    payment_status  VARCHAR(20)  NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'pending', 'paid', 'refunded')),
    paid_at         TIMESTAMPTZ,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- Контакты и доставка для уже существующей базы
ALTER TABLE orders ADD COLUMN IF NOT EXISTS customer_name VARCHAR(100) NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS phone VARCHAR(30) NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivery_method VARCHAR(20) NOT NULL DEFAULT 'pickup';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivery_cost INTEGER NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS city VARCHAR(100) NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS address TEXT NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_method VARCHAR(20) NOT NULL DEFAULT 'card';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS comment TEXT NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS promo_code VARCHAR(50) NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS promo_discount INTEGER NOT NULL DEFAULT 0 CHECK (promo_discount >= 0);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_status VARCHAR(20) NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'pending', 'paid', 'refunded'));
ALTER TABLE orders ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_orders_user_id ON orders (user_id);

-- Попытки онлайн-оплаты: у заказа может быть несколько попыток, успешная — одна
CREATE TABLE IF NOT EXISTS payments (
    id                  SERIAL PRIMARY KEY,
    order_id            INTEGER      NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    amount              INTEGER      NOT NULL CHECK (amount >= 0),
    status              VARCHAR(20)  NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'succeeded', 'failed', 'refunded')),
    provider            VARCHAR(30)  NOT NULL DEFAULT 'mock',
    provider_payment_id VARCHAR(100) NOT NULL UNIQUE,
    confirmation_url    TEXT         NOT NULL DEFAULT '',
    card_last4          VARCHAR(4),
    failure_reason      TEXT         NOT NULL DEFAULT '',
    created_at          TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ  NOT NULL DEFAULT now(),
    paid_at             TIMESTAMPTZ
);

ALTER TABLE payments ADD COLUMN IF NOT EXISTS confirmation_url TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_payments_order_id ON payments (order_id);

-- Промокоды: процент скидки на сумму товаров, лимит использований и срок действия
CREATE TABLE IF NOT EXISTS promo_codes (
    id               SERIAL PRIMARY KEY,
    code             VARCHAR(50)  NOT NULL UNIQUE,
    discount_percent SMALLINT     NOT NULL CHECK (discount_percent BETWEEN 1 AND 100),
    min_order_total  INTEGER      NOT NULL DEFAULT 0 CHECK (min_order_total >= 0),
    max_uses         INTEGER      CHECK (max_uses IS NULL OR max_uses >= 1),
    used_count       INTEGER      NOT NULL DEFAULT 0 CHECK (used_count >= 0),
    is_active        BOOLEAN      NOT NULL DEFAULT true,
    expires_at       DATE,
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at       TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- Позиции заказа: название, цена и скидка фиксируются на момент покупки
CREATE TABLE IF NOT EXISTS order_items (
    id         SERIAL PRIMARY KEY,
    order_id   INTEGER      NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id INTEGER      REFERENCES products(id) ON DELETE SET NULL,
    title      VARCHAR(200) NOT NULL,
    price      INTEGER      NOT NULL CHECK (price >= 0),
    discount   SMALLINT     NOT NULL DEFAULT 0 CHECK (discount BETWEEN 0 AND 100),
    quantity   INTEGER      NOT NULL CHECK (quantity >= 1)
);

CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items (order_id);

-- История статусов заказа: кто и когда изменил статус (снимок имени сохраняется после удаления пользователя)
CREATE TABLE IF NOT EXISTS order_status_history (
    id              SERIAL PRIMARY KEY,
    order_id        INTEGER      NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    status          VARCHAR(20)  NOT NULL CHECK (status IN ('new', 'processing', 'done', 'cancelled')),
    comment         TEXT         NOT NULL DEFAULT '',
    changed_by      INTEGER      REFERENCES users(id) ON DELETE SET NULL,
    changed_by_name VARCHAR(100) NOT NULL DEFAULT '',
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_order_status_history_order_id ON order_status_history (order_id);

-- Отзывы и рейтинг: один отзыв на пользователя и товар
CREATE TABLE IF NOT EXISTS reviews (
    id          SERIAL PRIMARY KEY,
    product_id  INTEGER      NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    user_id     INTEGER      REFERENCES users(id) ON DELETE SET NULL,
    author_name VARCHAR(100) NOT NULL,
    rating      SMALLINT     NOT NULL CHECK (rating BETWEEN 1 AND 5),
    text        TEXT         NOT NULL DEFAULT '',
    photos      JSONB        NOT NULL DEFAULT '[]'::jsonb,
    admin_reply TEXT         NOT NULL DEFAULT '',
    admin_reply_at TIMESTAMPTZ,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
    UNIQUE (product_id, user_id)
);

ALTER TABLE reviews ADD COLUMN IF NOT EXISTS photos JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS admin_reply TEXT NOT NULL DEFAULT '';
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS admin_reply_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_reviews_product_id ON reviews (product_id);

-- Отметки «Полезный отзыв»: один голос пользователя на отзыв
CREATE TABLE IF NOT EXISTS review_helpful (
    review_id  INTEGER     NOT NULL REFERENCES reviews(id) ON DELETE CASCADE,
    user_id    INTEGER     NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (review_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_review_helpful_review_id ON review_helpful (review_id);

-- Подборки и баннеры на главной: правило отбора товаров и оформление карточки
CREATE TABLE IF NOT EXISTS collections (
    id           SERIAL PRIMARY KEY,
    title        VARCHAR(100) NOT NULL,
    subtitle     VARCHAR(200) NOT NULL DEFAULT '',
    badge_text   VARCHAR(40)  NOT NULL DEFAULT '',
    rule         VARCHAR(30)  NOT NULL CHECK (rule IN ('hit', 'new', 'discounted', 'price_max')),
    filter_value INTEGER      CHECK (filter_value IS NULL OR filter_value > 0),
    is_active    BOOLEAN      NOT NULL DEFAULT true,
    sort_order   INTEGER      NOT NULL DEFAULT 0,
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- Настраиваемые шаблоны писем о статусах заказа
CREATE TABLE IF NOT EXISTS email_templates (
    key        VARCHAR(50)  PRIMARY KEY,
    name       VARCHAR(100) NOT NULL,
    subject    VARCHAR(255) NOT NULL,
    body       TEXT         NOT NULL,
    sort_order INTEGER      NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- Журнал писем: отправленные через SMTP и тестовый режим (без SMTP) для просмотра в админке
CREATE TABLE IF NOT EXISTS email_log (
    id           SERIAL PRIMARY KEY,
    template_key VARCHAR(50)  NOT NULL DEFAULT '',
    recipient    VARCHAR(255) NOT NULL DEFAULT '',
    subject      VARCHAR(255) NOT NULL DEFAULT '',
    body         TEXT         NOT NULL DEFAULT '',
    status       VARCHAR(20)  NOT NULL DEFAULT 'test' CHECK (status IN ('sent', 'test', 'failed')),
    error        TEXT         NOT NULL DEFAULT '',
    order_id     INTEGER      REFERENCES orders(id) ON DELETE SET NULL,
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_email_log_created_at ON email_log (created_at DESC);

-- Избранные товары пользователя
CREATE TABLE IF NOT EXISTS favorites (
    user_id    INTEGER     NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    product_id INTEGER     NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, product_id)
);

CREATE INDEX IF NOT EXISTS idx_favorites_product_id ON favorites (product_id);
