-- LaxmanRekha master admin suite
-- Adds enquiry, customer, order, analytics, content and settings tables.
-- Existing products, categories and image references are preserved.

ALTER TABLE categories
  ADD COLUMN IF NOT EXISTS description text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS thumbnail_url text,
  ADD COLUMN IF NOT EXISTS display_order integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();

ALTER TABLE products
  ADD COLUMN IF NOT EXISTS original_price_paise integer,
  ADD COLUMN IF NOT EXISTS stock_quantity integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS low_stock_threshold integer NOT NULL DEFAULT 5,
  ADD COLUMN IF NOT EXISTS is_featured boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_trending boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_new_arrival boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_visible boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS sku text,
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();

UPDATE products
  SET stock_quantity = CASE WHEN in_stock THEN 25 ELSE 0 END
  WHERE stock_quantity = 0 AND in_stock;

ALTER TABLE product_images
  ADD COLUMN IF NOT EXISTS sort_order integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS is_primary boolean NOT NULL DEFAULT false;

UPDATE product_images i
  SET sort_order = ordered.position,
      is_primary = ordered.position = 1
  FROM (
    SELECT id, row_number() OVER (PARTITION BY product_id ORDER BY id) AS position
    FROM product_images
  ) ordered
  WHERE i.id = ordered.id AND i.sort_order = 0;

CREATE UNIQUE INDEX IF NOT EXISTS product_images_one_primary
  ON product_images (product_id) WHERE is_primary;

ALTER TABLE product_images DROP CONSTRAINT IF EXISTS product_images_storage;
ALTER TABLE product_images ADD CONSTRAINT product_images_storage CHECK (
  (blob_url IS NULL AND blob_pathname IS NULL AND filename IS NOT NULL AND thumbnail IS NOT NULL)
  OR (blob_url IS NOT NULL AND NOT is_demo)
);

CREATE TABLE IF NOT EXISTS customers (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL,
  phone text NOT NULL,
  email text,
  city text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  last_activity_at timestamptz NOT NULL DEFAULT now(),
  anonymized_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS customers_phone_key ON customers (phone);
CREATE INDEX IF NOT EXISTS customers_activity ON customers (last_activity_at DESC);
CREATE INDEX IF NOT EXISTS customers_created ON customers (created_at DESC);

CREATE TABLE IF NOT EXISTS enquiries (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  reference text NOT NULL UNIQUE,
  customer_id integer NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
  source text NOT NULL DEFAULT 'general',
  status text NOT NULL DEFAULT 'new'
    CHECK (status IN ('new', 'contacted', 'interested', 'confirmed', 'cancelled', 'closed')),
  subtotal_paise integer NOT NULL DEFAULT 0,
  total_paise integer NOT NULL DEFAULT 0,
  internal_notes text NOT NULL DEFAULT '',
  is_read boolean NOT NULL DEFAULT false,
  whatsapp_redirected_at timestamptz,
  whatsapp_redirect_count integer NOT NULL DEFAULT 0,
  idempotency_key text,
  visitor_id text,
  session_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS enquiries_idempotency_key
  ON enquiries (idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS enquiries_created ON enquiries (created_at DESC);
CREATE INDEX IF NOT EXISTS enquiries_customer ON enquiries (customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS enquiries_status ON enquiries (status, created_at DESC);

CREATE TABLE IF NOT EXISTS enquiry_items (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  enquiry_id integer NOT NULL REFERENCES enquiries(id) ON DELETE CASCADE,
  product_id integer REFERENCES products(id) ON DELETE SET NULL,
  product_name text NOT NULL,
  product_slug text,
  thumbnail_url text,
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_price_paise integer NOT NULL CHECK (unit_price_paise >= 0),
  line_total_paise integer NOT NULL CHECK (line_total_paise >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS enquiry_items_enquiry ON enquiry_items (enquiry_id, id);
CREATE INDEX IF NOT EXISTS enquiry_items_product ON enquiry_items (product_id);

CREATE TABLE IF NOT EXISTS orders (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_number text NOT NULL UNIQUE,
  customer_id integer NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
  enquiry_id integer REFERENCES enquiries(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled')),
  payment_status text NOT NULL DEFAULT 'unpaid'
    CHECK (payment_status IN ('unpaid', 'partially_paid', 'paid', 'refunded')),
  subtotal_paise integer NOT NULL DEFAULT 0,
  discount_paise integer NOT NULL DEFAULT 0,
  delivery_paise integer NOT NULL DEFAULT 0,
  total_paise integer NOT NULL DEFAULT 0,
  paid_paise integer NOT NULL DEFAULT 0,
  payment_method text NOT NULL DEFAULT 'whatsapp',
  shipping_name text NOT NULL DEFAULT '',
  shipping_phone text NOT NULL DEFAULT '',
  shipping_address text NOT NULL DEFAULT '',
  shipping_city text NOT NULL DEFAULT '',
  shipping_state text NOT NULL DEFAULT '',
  shipping_pincode text NOT NULL DEFAULT '',
  tracking_number text NOT NULL DEFAULT '',
  internal_notes text NOT NULL DEFAULT '',
  stock_deducted boolean NOT NULL DEFAULT false,
  confirmed_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS orders_created ON orders (created_at DESC);
CREATE INDEX IF NOT EXISTS orders_customer ON orders (customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS orders_status ON orders (status, created_at DESC);
CREATE INDEX IF NOT EXISTS orders_payment ON orders (payment_status, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS orders_enquiry_unique
  ON orders (enquiry_id) WHERE enquiry_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS order_items (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id integer NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id integer REFERENCES products(id) ON DELETE SET NULL,
  product_name text NOT NULL,
  product_slug text,
  thumbnail_url text,
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_price_paise integer NOT NULL CHECK (unit_price_paise >= 0),
  line_total_paise integer NOT NULL CHECK (line_total_paise >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS order_items_order ON order_items (order_id, id);
CREATE INDEX IF NOT EXISTS order_items_product ON order_items (product_id);

CREATE TABLE IF NOT EXISTS analytics_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  visitor_id text,
  session_id text,
  customer_id integer REFERENCES customers(id) ON DELETE SET NULL,
  event_type text NOT NULL,
  product_id integer REFERENCES products(id) ON DELETE SET NULL,
  page_path text,
  referrer text,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  device_category text NOT NULL DEFAULT 'desktop',
  metadata jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS analytics_events_created ON analytics_events (created_at DESC);
CREATE INDEX IF NOT EXISTS analytics_events_type_created ON analytics_events (event_type, created_at DESC);
CREATE INDEX IF NOT EXISTS analytics_events_visitor ON analytics_events (visitor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS analytics_events_session ON analytics_events (session_id);
CREATE INDEX IF NOT EXISTS analytics_events_product ON analytics_events (product_id, event_type);
CREATE INDEX IF NOT EXISTS analytics_events_customer ON analytics_events (customer_id, created_at DESC);

CREATE TABLE IF NOT EXISTS banners (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  eyebrow text NOT NULL DEFAULT 'Premium Accessories',
  heading text NOT NULL,
  description text NOT NULL DEFAULT '',
  image_url text NOT NULL,
  mobile_image_url text,
  cta_text text NOT NULL DEFAULT 'Shop the Collection',
  cta_link text NOT NULL DEFAULT '/#collection',
  display_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS banners_active_order ON banners (is_active, display_order, id);

CREATE TABLE IF NOT EXISTS collections (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  description text NOT NULL DEFAULT '',
  image_url text,
  display_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS collections_active_order ON collections (is_active, display_order, id);

CREATE TABLE IF NOT EXISTS collection_products (
  collection_id integer NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
  product_id integer NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  position integer NOT NULL DEFAULT 0,
  PRIMARY KEY (collection_id, product_id)
);
CREATE INDEX IF NOT EXISTS collection_products_product ON collection_products (product_id);

CREATE TABLE IF NOT EXISTS store_settings (
  key text PRIMARY KEY,
  value text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO store_settings (key, value) VALUES
  ('store_name', 'LaxmanRekha Accessories'),
  ('logo_url', '/images/logo.png'),
  ('whatsapp_number', '917666061472'),
  ('contact_email', ''),
  ('store_address', ''),
  ('instagram_url', ''),
  ('facebook_url', ''),
  ('youtube_url', ''),
  ('delivery_charge_paise', '0'),
  ('free_delivery_threshold_paise', '49900'),
  ('stock_deduction_stage', 'confirmed'),
  ('return_policy', 'We accept returns within 7 days of delivery for unused products in their original packaging. Contact us on WhatsApp with your order number to start a return.'),
  ('privacy_policy', 'We collect the name, WhatsApp number, city and optional email you submit to process an enquiry. Your details are used only to confirm availability and delivery, and are never sold. Enquiries are stored securely and analytics are first-party and anonymous. You can ask us to correct or delete your details at any time.'),
  ('announcement_bar', 'Free Delivery on Orders Above ₹499'),
  ('store_available', 'true'),
  ('meta_title', 'LaxmanRekha Accessories')
ON CONFLICT (key) DO NOTHING;

UPDATE categories SET display_order = id WHERE display_order = 0;
