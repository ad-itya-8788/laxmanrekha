CREATE TABLE admins (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL
);
CREATE TABLE categories (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL,
  slug text NOT NULL UNIQUE
);
CREATE UNIQUE INDEX categories_name_unique ON categories (lower(name));
CREATE TABLE products (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  category_id integer NOT NULL REFERENCES categories(id),
  price_paise integer NOT NULL CHECK (price_paise > 0),
  description text NOT NULL,
  in_stock boolean NOT NULL DEFAULT true,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  is_demo boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX products_catalog ON products (id DESC) WHERE status = 'published';
CREATE INDEX products_category_catalog ON products (category_id, id DESC);
CREATE TABLE product_images (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  product_id integer NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  filename text NOT NULL UNIQUE,
  thumbnail text NOT NULL UNIQUE,
  is_demo boolean NOT NULL DEFAULT false
);
CREATE INDEX product_images_product ON product_images (product_id, id);
CREATE TABLE sessions (
  sid varchar PRIMARY KEY,
  sess json NOT NULL,
  expire timestamp(6) NOT NULL
);
CREATE INDEX sessions_expire ON sessions (expire);
