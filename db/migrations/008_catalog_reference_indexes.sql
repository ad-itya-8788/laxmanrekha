-- All-status category counts and foreign-key checks include drafts.
CREATE INDEX IF NOT EXISTS products_category_reference_idx ON products (category_id);

-- Removal checks look up surviving product references by exact Blob URL.
CREATE INDEX IF NOT EXISTS product_images_blob_reference_idx
  ON product_images (blob_url) WHERE blob_url IS NOT NULL;
