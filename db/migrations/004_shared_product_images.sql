-- Product photos may be shared by duplicated drafts, so filename/thumbnail
-- references are no longer globally unique. Storage paths remain unguessable.
ALTER TABLE product_images DROP CONSTRAINT IF EXISTS product_images_filename_key;
ALTER TABLE product_images DROP CONSTRAINT IF EXISTS product_images_thumbnail_key;
