-- Performance indexes derived from the actual storefront and admin queries.
-- Every index is additive (IF NOT EXISTS) and does not change existing data.
-- Primary keys, unique slugs/references and existing indexes are intentionally
-- not duplicated.

-- Storefront catalogue: WHERE status='published' AND is_visible, ordered by
-- featured/trending/id. Partial indexes keep write overhead low.
CREATE INDEX IF NOT EXISTS products_storefront_order
  ON products (is_featured DESC, is_trending DESC, id DESC)
  WHERE status = 'published' AND is_visible;

CREATE INDEX IF NOT EXISTS products_storefront_category_order
  ON products (category_id, is_featured DESC, is_trending DESC, id DESC)
  WHERE status = 'published' AND is_visible;

-- Product gallery + thumbnail queries order by is_primary, sort_order, id.
CREATE INDEX IF NOT EXISTS product_images_display_order
  ON product_images (product_id, is_primary DESC, sort_order, id);

-- /media/:file looks images up by filename OR thumbnail. These were unique
-- constraints before migration 004 dropped them, so recreate non-unique indexes.
CREATE INDEX IF NOT EXISTS product_images_filename
  ON product_images (filename) WHERE filename IS NOT NULL;
CREATE INDEX IF NOT EXISTS product_images_thumbnail
  ON product_images (thumbnail) WHERE thumbnail IS NOT NULL;

-- Admin notification badge counts unread enquiries on every admin request.
CREATE INDEX IF NOT EXISTS enquiries_unread
  ON enquiries (created_at DESC) WHERE is_read = false;

-- Case-insensitive "contains" searches used by admin product/customer/order/
-- enquiry screens. B-tree indexes cannot serve leading-wildcard ILIKE.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS products_name_trgm
  ON products USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS products_sku_trgm
  ON products USING gin (sku gin_trgm_ops) WHERE sku IS NOT NULL;
CREATE INDEX IF NOT EXISTS customers_name_trgm
  ON customers USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS customers_phone_trgm
  ON customers USING gin (phone gin_trgm_ops);
CREATE INDEX IF NOT EXISTS customers_email_trgm
  ON customers USING gin (email gin_trgm_ops) WHERE email IS NOT NULL;
CREATE INDEX IF NOT EXISTS customers_city_trgm
  ON customers USING gin (city gin_trgm_ops) WHERE city IS NOT NULL;
CREATE INDEX IF NOT EXISTS enquiries_reference_trgm
  ON enquiries USING gin (reference gin_trgm_ops);
CREATE INDEX IF NOT EXISTS enquiry_items_name_trgm
  ON enquiry_items USING gin (product_name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS orders_number_trgm
  ON orders USING gin (order_number gin_trgm_ops);
CREATE INDEX IF NOT EXISTS orders_tracking_trgm
  ON orders USING gin (tracking_number gin_trgm_ops) WHERE tracking_number <> '';
