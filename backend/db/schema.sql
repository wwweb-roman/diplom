-- Схема БД интернет-магазина (PostgreSQL)

CREATE TABLE IF NOT EXISTS users (
    id            SERIAL PRIMARY KEY,
    name          VARCHAR(100) NOT NULL,
    login         VARCHAR(50)  NOT NULL UNIQUE,
    password_hash TEXT         NOT NULL,
    role          SMALLINT     NOT NULL DEFAULT 2 CHECK (role IN (0, 1, 2)),
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);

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
