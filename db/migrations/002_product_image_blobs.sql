ALTER TABLE product_images
  ALTER COLUMN filename DROP NOT NULL,
  ALTER COLUMN thumbnail DROP NOT NULL,
  ADD COLUMN blob_url text,
  ADD COLUMN blob_pathname text UNIQUE,
  ADD CONSTRAINT product_images_storage CHECK (
    (blob_url IS NULL AND blob_pathname IS NULL AND filename IS NOT NULL AND thumbnail IS NOT NULL)
    OR (blob_url IS NOT NULL AND blob_pathname IS NOT NULL AND filename IS NULL AND thumbnail IS NULL AND NOT is_demo)
  );

CREATE TABLE pending_product_uploads (
  pathname text PRIMARY KEY,
  admin_id integer NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
  content_type text NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE INDEX pending_product_uploads_expiry ON pending_product_uploads (expires_at);
