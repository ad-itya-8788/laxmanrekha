import { randomUUID } from 'node:crypto';
import { db } from './db.js';
import { smtpConfig, sendEmail, deliveryFailure } from './email-smtp.js';
import { renderEnquiryEmail } from './email-templates.js';
import { getSettings } from './settings.js';

export async function enqueueEnquiryEmails(client, enquiryId, customerEmail, payload) {
  await client.query(
    `INSERT INTO email_outbox (enquiry_id, email_type, recipient, payload)
     SELECT $1, email_type, recipient, $4::jsonb
     FROM (VALUES ('owner', $2::text), ('customer', $3::text)) AS jobs(email_type, recipient)
     WHERE email_type = 'owner' OR recipient IS NOT NULL
     ON CONFLICT (enquiry_id, email_type) DO NOTHING`,
    [enquiryId, process.env.EMAIL_OWNER || null, customerEmail || null, JSON.stringify(payload)],
  );
}

function getAttemptLimit() {
  const configuredLimit = Number(process.env.EMAIL_MAX_ATTEMPTS || 5);
  return Number.isInteger(configuredLimit) && configuredLimit >= 1 && configuredLimit <= 10 ? configuredLimit : 5;
}

export async function processEmailOutbox() {
  const config = smtpConfig();
  if (!config) return { configured: false, processed: 0 };
  const limit = getAttemptLimit();
  await db.query(
    `UPDATE email_outbox SET status = 'failed', last_error = 'Delivery interrupted at attempt limit',
       locked_at = NULL, lease_token = NULL, updated_at = now()
     WHERE attempts >= $1 AND ((status = 'processing' AND locked_at < now() - interval '5 minutes')
       OR status = 'pending')`, [limit],
  );

  // Claim only when a lane can send immediately. Leave time for SMTP before the function deadline.
  const claimUntil = Date.now() + 15000;
  async function drainLane() {
    let processed = 0;
    while (processed < 5 && Date.now() < claimUntil && await deliverOne(config, limit)) processed += 1;
    return processed;
  }
  const results = await Promise.allSettled([drainLane(), drainLane()]);
  if (results.some(result => result.status === 'rejected')) throw new Error('Email outbox database operation failed');
  return { configured: true, processed: results.reduce((count, result) => count + result.value, 0) };
}

export async function processEnquiryEmails(enquiryId) {
  const config = smtpConfig();
  if (!config) return { configured: false, processed: 0 };
  const { rows } = await db.query(
    `SELECT id FROM email_outbox
     WHERE enquiry_id = $1 AND status = 'pending' AND next_attempt_at <= now()
     ORDER BY id`,
    [enquiryId],
  );
  const results = await Promise.all(rows.map(({ id }) => deliverOne(config, getAttemptLimit(), id)));
  return { configured: true, processed: results.filter(Boolean).length };
}

async function deliverOne(config, limit, targetedId = null) {
  const token = randomUUID();
  const { rows: [job] } = await db.query(
    `WITH candidate AS (
       SELECT id FROM email_outbox
       WHERE attempts < $2 AND ($4::bigint IS NULL OR id = $4) AND (
         (status = 'pending' AND next_attempt_at <= now())
         OR (status = 'processing' AND locked_at < now() - interval '5 minutes'))
       ORDER BY next_attempt_at, id LIMIT 1 FOR UPDATE SKIP LOCKED
     )
     UPDATE email_outbox AS j SET status = 'processing', attempts = attempts + 1,
       locked_at = now(), lease_token = $1, updated_at = now(),
       recipient = CASE WHEN j.email_type = 'owner' THEN $3 ELSE j.recipient END
     FROM candidate WHERE j.id = candidate.id RETURNING j.*`, [token, limit, config.owner, targetedId],
  );
  if (!job) return false;

  let failure;
  try {
    await sendEmail(config, {
      ...renderEnquiryEmail(job.email_type, job.payload),
      to: { address: job.recipient, name: '' },
      messageId: '<enquiry-' + (job.delivery_key || job.payload.reference + '-' + job.email_type) + '@' + config.user.split('@').at(-1) + '>',
    });
  } catch (error) {
    failure = deliveryFailure(error);
    console.error('Enquiry email delivery failed:', failure.reason);
  }

  const status = failure ? (failure.temporary && job.attempts < limit ? 'pending' : 'failed') : 'sent';
  const delay = Math.min(3600, 60 * 2 ** (job.attempts - 1));
  await db.query(
    `UPDATE email_outbox SET status = $3, locked_at = NULL, lease_token = NULL,
       sent_at = CASE WHEN $3 = 'sent' THEN now() ELSE NULL END,
       next_attempt_at = CASE WHEN $3 = 'pending' THEN now() + $4 * interval '1 second' ELSE next_attempt_at END,
       last_error = $5, updated_at = now(),
       payload = CASE WHEN $3 = 'sent' THEN '{}'::jsonb ELSE payload END,
       delivery_log = jsonb_build_array(jsonb_build_object('at', now(), 'status', $3::text,
         'attempt', attempts, 'reason', $5::text)) || jsonb_path_query_array(delivery_log, '$[0 to 18]')
     WHERE id = $1 AND lease_token = $2`,
    [job.id, token, status, delay, failure?.reason ?? null],
  );
  return true;
}

export async function sendEnquiryEmailNow(enquiryId, type, resend) {
  const config = smtpConfig();
  if (!config) return { error: 'Email delivery is not configured.', status: 503 };
  const existing = await db.query(
    'SELECT 1 FROM email_outbox WHERE enquiry_id = $1 AND email_type = $2',
    [enquiryId, type],
  );
  const settings = resend ? await getSettings() : null;
  if (!existing.rowCount && !resend) {
    const { rows: [details] } = await db.query(
      `SELECT e.id, e.reference, e.source, e.created_at, c.name, c.phone, c.email, c.address, c.city
       FROM enquiries e JOIN customers c ON c.id = e.customer_id
       WHERE e.id = $1 AND c.anonymized_at IS NULL`,
      [enquiryId],
    );
    if (!details) return { error: 'This enquiry is no longer available for email.', status: 404 };

    const recipient = type === 'owner' ? config.owner : details.email;
    if (!recipient) {
      return {
        error: type === 'owner' ? 'The owner email address is not configured.' : 'This customer has no email address saved.',
        status: 409,
      };
    }

    const currentSettings = await getSettings();
    const lines = (await db.query(
      `SELECT i.product_name, i.product_slug, i.thumbnail_url, i.quantity, i.unit_price_paise, i.line_total_paise,
         p.description, category.name AS category
       FROM enquiry_items i
       LEFT JOIN products p ON p.id = i.product_id
       LEFT JOIN categories category ON category.id = p.category_id
       WHERE i.enquiry_id = $1 ORDER BY i.id`,
      [enquiryId],
    )).rows;
    const payload = {
      reference: details.reference,
      source: details.source,
      createdAt: details.created_at,
      storePhone: currentSettings.whatsapp_number,
      name: details.name,
      phone: details.phone,
      email: details.email,
      address: details.address,
      city: details.city,
      lines,
    };
    await db.query(
      `INSERT INTO email_outbox (enquiry_id, email_type, recipient, payload)
       VALUES ($1, $2, $3, $4::jsonb) ON CONFLICT (enquiry_id, email_type) DO NOTHING`,
      [enquiryId, type, recipient, JSON.stringify(payload)],
    );
  }

  const { rows: [job] } = await db.query(
    `UPDATE email_outbox j SET status = 'pending', attempts = 0, last_error = NULL,
       locked_at = NULL, lease_token = NULL, next_attempt_at = now(), updated_at = now(),
       delivery_key = CASE WHEN $3 THEN gen_random_uuid() ELSE j.delivery_key END,
       payload = CASE WHEN $3 THEN jsonb_build_object(
         'reference', e.reference, 'source', e.source, 'createdAt', e.created_at,
         'storePhone', $4::text, 'name', c.name, 'phone', c.phone,
         'email', CASE WHEN j.email_type = 'customer' THEN j.recipient
                  ELSE (SELECT em.recipient FROM email_outbox em WHERE em.enquiry_id = e.id AND em.email_type = 'customer') END,
         'address', c.address, 'city', c.city, 'lines', coalesce((
           SELECT jsonb_agg(jsonb_build_object(
             'product_name', i.product_name, 'product_slug', i.product_slug, 'thumbnail_url', i.thumbnail_url,
             'quantity', i.quantity, 'unit_price_paise', i.unit_price_paise, 'line_total_paise', i.line_total_paise,
             'description', p.description, 'category', category.name) ORDER BY i.id)
           FROM enquiry_items i LEFT JOIN products p ON p.id = i.product_id
           LEFT JOIN categories category ON category.id = p.category_id WHERE i.enquiry_id = e.id
         ), '[]'::jsonb)) ELSE j.payload END
     FROM enquiries e JOIN customers c ON c.id = e.customer_id
     WHERE j.enquiry_id = e.id AND e.id = $1 AND j.email_type = $2 AND c.anonymized_at IS NULL
       AND (($3 AND j.status = 'sent') OR (NOT $3 AND (
         j.status IN ('pending', 'failed')
         OR (j.status = 'processing' AND j.locked_at < now() - interval '5 minutes'))))
     RETURNING j.id`, [enquiryId, type, resend, settings?.whatsapp_number ?? null],
  );
  if (!job) return { error: 'This email is no longer available for that action. Refresh its status.', status: 409 };
  await deliverOne(config, getAttemptLimit(), job.id);
  return { email: (await db.query(
    `SELECT email_type, recipient, status, attempts, created_at, updated_at, next_attempt_at,
       sent_at, last_error, delivery_log FROM email_outbox WHERE id = $1`, [job.id],
  )).rows[0] };
}

export function startEmailWorker() {
  async function poll() {
    try {
      await processEmailOutbox();
    } catch {
      console.error('Email outbox database operation failed');
    } finally {
      setTimeout(poll, 5000).unref();
    }
  }
  void poll();
}
