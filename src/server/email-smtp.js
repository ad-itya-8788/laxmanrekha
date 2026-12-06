import nodemailer from 'nodemailer';

let transporter;

export function smtpConfig() {
  const { EMAIL_HOST: host, EMAIL_PORT, EMAIL_USER: user, EMAIL_PASSWORD: pass,
    EMAIL_FROM: from, EMAIL_OWNER: owner } = process.env;
  const port = Number(EMAIL_PORT);
  if (!host || !user || !pass?.trim() || !from || !owner || ![465, 587].includes(port)) return null;
  return { host, port, user, pass: pass.replace(/\s/g, ''), from, owner };
}

export async function sendEmail(config, mail) {
  transporter ??= nodemailer.createTransport({
    host: config.host, port: config.port, secure: config.port === 465, requireTLS: true,
    auth: { user: config.user, pass: config.pass },
    connectionTimeout: 6000, greetingTimeout: 6000, socketTimeout: 10000, dnsTimeout: 5000,
    disableFileAccess: true, disableUrlAccess: true,
  });
  const result = await transporter.sendMail({ ...mail, from: config.from });
  if (!result.accepted?.length) throw Object.assign(new Error('SMTP recipient rejected'), { code: 'EENVELOPE' });
}

export function deliveryFailure(error) {
  const status = Number(error.responseCode);
  if (status >= 400 && status < 500) return { temporary: true, reason: 'Temporary SMTP rejection (' + status + ')' };
  if (error.code === 'EAUTH') return { temporary: false, reason: 'SMTP authentication failed' };
  if (status >= 500 && status <= 599) return { temporary: false, reason: 'Permanent SMTP rejection (' + status + ')' };
  if (['ETIMEDOUT', 'ECONNECTION', 'ESOCKET', 'EDNS', 'EAI_AGAIN', 'ECONNRESET'].includes(error.code)) {
    return { temporary: true, reason: 'SMTP connection interrupted' };
  }
  return { temporary: false, reason: 'Email preparation or envelope failed' };
}
