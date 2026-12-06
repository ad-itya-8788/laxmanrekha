ALTER TABLE email_outbox
  ADD COLUMN delivery_key uuid NOT NULL DEFAULT gen_random_uuid(),
  ADD COLUMN delivery_log jsonb NOT NULL DEFAULT '[]'::jsonb;

UPDATE email_outbox
SET delivery_log = jsonb_build_array(jsonb_build_object(
  'at', coalesce(sent_at, updated_at), 'status', status, 'attempt', attempts, 'reason', last_error))
WHERE attempts > 0 AND status IN ('sent', 'failed', 'pending');
