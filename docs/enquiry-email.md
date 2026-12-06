## Enquiry email notifications

The enquiry endpoint commits the enquiry, product snapshots and eligible email jobs in one transaction. A missing or invalid customer email leaves the owner notification eligible. Gmail delivery runs independently.

### Deployment

1. Set `APP_URL` to the public HTTPS storefront origin. Product images use their public blob URLs or storefront paths resolved against this origin.
2. Set `EMAIL_HOST=smtp.gmail.com`, `EMAIL_PORT=587`, `EMAIL_USER` to the Gmail login, `EMAIL_PASSWORD` to its Gmail App Password, `EMAIL_FROM` to the sender identity and `EMAIL_OWNER` to the owner inbox. Keep these settings on the backend. `EMAIL_MAX_ATTEMPTS` defaults to 5.
3. Run `npm run db:migrate` against the target database before deploying the new code.
4. For Vercel, set a strong `CRON_SECRET` on production and deploy. The configured cron invokes `GET /api/internal/email-outbox` once a minute. Vercel Pro and Enterprise support this cadence. On a Hobby environment, use a long-running Node worker for timely processing and remove the minute cron from the deployment configuration. A standalone Node process started with `npm start` polls PostgreSQL every five seconds. [Vercel cron limits](https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing)
5. Submit a controlled enquiry using an address you own. In the enquiry detail view, an admin can see the recorded recipients, SMTP acceptance time and recent attempts. **Send now** processes a pending or failed notification. **Resend email** asks for confirmation before sending another copy to the recorded recipient.

For a local worker, `EMAIL_PUBLIC_URL` can point to the live HTTPS storefront so product links and the brand logo open outside localhost. The customer fireworks GIF uses the deployed `/images/email-celebration.gif` asset on Vercel. A standalone worker can use the same public asset through `EMAIL_CELEBRATION_URL`. When the asset is unavailable or remote images are blocked, the email still shows a static gift motif or image alt text.

The worker claims jobs with `FOR UPDATE SKIP LOCKED` and releases database locks before SMTP. It backs off for temporary failures and can reclaim an interrupted job after five minutes. The delivery timestamp records SMTP acceptance. A crash between acceptance and the database update can cause a duplicate on retry.

Local previews use fictional contact and product details. Only their image references point to local assets for offline viewing.

- [Owner notification](email-previews/owner.html)
- [Customer acknowledgement](email-previews/customer.html)
