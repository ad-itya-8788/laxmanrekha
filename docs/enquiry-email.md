## Enquiry email notifications

The enquiry endpoint requires a valid customer email and complete delivery address. It commits the enquiry, customer details, product snapshots and both email jobs in one transaction, then attempts delivery during the same request. Email failures never roll back the saved enquiry; the outbox records the failure for admin retry.

### Deployment

1. Set `APP_URL` to the public HTTPS storefront origin. Product images use their public blob URLs or storefront paths resolved against this origin.
2. Set `EMAIL_HOST=smtp.gmail.com`, `EMAIL_PORT=587`, `EMAIL_USER` to the Gmail login, `EMAIL_PASSWORD` to its Gmail App Password, `EMAIL_FROM` to the sender identity and `EMAIL_OWNER` to the owner inbox. All six `EMAIL_*` settings must be present for customer confirmations and owner alerts. Keep them on the backend; never expose them in frontend code. `EMAIL_MAX_ATTEMPTS` defaults to 5.
3. Run `npm run db:migrate` against the target database before deploying the new code.
4. On Vercel Hobby, no Cron Job is configured. New enquiry emails are attempted after the enquiry is saved. SMTP failures remain in the outbox and can be retried from the admin enquiry view with **Send now** or **Resend email**. A standalone Node process started with `npm start` also polls PostgreSQL every five seconds for local retry processing.
5. Submit a controlled enquiry using an address you own. In the enquiry detail view, an admin can see the recorded recipients, SMTP acceptance time and recent attempts. **Send now** processes a pending or failed notification. **Resend email** asks for confirmation before sending another copy to the recorded recipient.

For a local worker, `EMAIL_PUBLIC_URL` can point to the live HTTPS storefront so product links and the brand logo open outside localhost. The customer fireworks GIF uses the deployed `/images/email-celebration.gif` asset on Vercel. A standalone worker can use the same public asset through `EMAIL_CELEBRATION_URL`. When the asset is unavailable or remote images are blocked, the email still shows a static gift motif or image alt text.

The worker claims jobs with `FOR UPDATE SKIP LOCKED` and releases database locks before SMTP. It backs off for temporary failures and can reclaim an interrupted job after five minutes. The delivery timestamp records SMTP acceptance. A crash between acceptance and the database update can cause a duplicate on retry.

Local previews use fictional contact and product details. Only their image references point to local assets for offline viewing.

- [Owner notification](email-previews/owner.html)
- [Customer acknowledgement](email-previews/customer.html)
