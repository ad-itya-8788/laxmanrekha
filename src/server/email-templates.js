import { appUrl } from './config.js';
import { whatsappLink, phoneDisplay } from './phone.js';
import { emailImagePath } from './images.js';

const burgundy = '#800020';
const dark = '#500014';
const gold = '#D4AF37';
const pink = '#F8E5E1';
const ivory = '#FFF9F2';
const border = '#EAD8CF';
const brand = 'LaxmanRekha Accessories';
const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });
const date = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' });
const escapes = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = value => String(value ?? '').replace(/[&<>"']/g, character => escapes[character]);
const singleLine = value => String(value ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim();
const price = paise => money.format(paise / 100);
const heading = (content, size = 22) => `<div style="font:bold ${size}px Georgia,serif;color:${dark};line-height:1.2">${content}</div>`;

function httpsUrl(value) {
  if (!value || !/^(?:https:\/\/|\/(?!\/))/i.test(value)) return '';
  try {
    const url = new URL(value, process.env.EMAIL_PUBLIC_URL || appUrl);
    if (url.protocol === 'https:' && !url.username && !url.password
      && url.hostname.includes('.') && !/^(?:\d+\.){3}\d+$|(?:^|\.)localhost$|\.(?:local|internal)$/i.test(url.hostname)) return url.href;
  } catch {
    return '';
  }
  return '';
}

const table = (content, style = '') => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="${style}">${content}</table>`;
function button(label, url, theme = 'burgundy') {
  if (!url) return '';
  const [fill, accent, ink] = {
    burgundy: ['#89062C', '#BB1745', '#FFFFFF'],
    gold: ['#F7D681', '#FFEAB0', '#500014'],
    rose: ['#F8E5E1', '#FFF2EB', '#500014'],
  }[theme];
  return `<table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="margin:10px auto">
    <tr><td align="center" bgcolor="${fill}" style="background-color:${fill};background-image:linear-gradient(120deg,${accent},${fill});border:1px solid #D4AF37;border-radius:11px;mso-padding-alt:13px 26px">
      <a class="${theme === 'burgundy' ? 'primary-cta' : 'email-cta'}" href="${esc(url)}" style="display:inline-block;padding:13px 26px;mso-padding-alt:0;border-radius:11px;color:${ink};text-decoration:none;font:bold 17px Georgia,serif;line-height:22px">${label}</a>
    </td></tr></table>`;
}

function card(title, content) {
  return table(`${title ? `<tr><td bgcolor="${pink}" style="padding:10px 16px">${heading(title)}</td></tr>` : ''}
    <tr><td style="padding:14px 16px">${content}</td></tr>`,
  `border:1px solid ${border};border-radius:14px;margin-bottom:16px;background:#fffaf7`);
}

function productCard(line, owner) {
  const url = httpsUrl('/products/' + encodeURIComponent(line.product_slug));
  const image = httpsUrl(emailImagePath(line.thumbnail_url)) || httpsUrl(line.thumbnail_url);
  const alt = esc(line.product_name);
  return card(owner ? 'Enquiry / Product Details' : '', table(`<tr>
    ${image ? `<td class="photo" width="136" valign="top" style="padding-right:16px"><img src="${esc(image)}" width="120" alt="${alt}" style="display:block;width:100%;max-width:120px;height:auto;border:0;border-radius:10px"></td>` : ''}
    <td class="detail" valign="top" style="overflow-wrap:anywhere">
      ${heading(alt)}
      <div style="margin:5px 0;color:#8b500e;font:bold 24px Georgia,serif">${price(line.unit_price_paise)}</div>
      <div>${esc(line.category)} &middot; Quantity ${esc(line.quantity)}</div>
      ${owner ? `<div>Estimated subtotal ${price(line.line_total_paise)}</div>` : `<div style="margin-top:5px">${esc(line.description)}</div>`}
      ${button('View Product', url, 'gold')}
    </td></tr>`));
}

function layout(title, body, owner) {
  const logo = httpsUrl('/images/logo.png');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)}</title><style>
  @keyframes cta-glow{0%,100%{box-shadow:0 0 0 rgba(212,175,55,0)}50%{box-shadow:0 0 14px rgba(212,175,55,.85)}}
  @media (prefers-reduced-motion:no-preference){.primary-cta{animation:cta-glow 1.8s ease-in-out 3}}
  @media only screen and (max-width:480px){.pad{padding:16px!important}.photo,.detail{display:block!important;width:auto!important}.photo{padding:0 0 12px!important}}
  </style></head>
  <body style="margin:0;padding:0;background:#f8eee9;color:#32151B;font:16px Arial,sans-serif;line-height:1.45">
  ${table(`<tr><td align="center" style="padding:12px 4px">
  <!--[if mso]><table role="presentation" width="600" align="center"><tr><td><![endif]-->
  ${table(`<tr><td bgcolor="${dark}" align="center" style="padding:18px 12px;border-bottom:4px solid ${gold};background-image:linear-gradient(140deg,#500014,#790D2B,#460012);color:#F8D489;border-radius:14px 14px 28% 12%">
    ${table(`<tr><td width="15%" align="left" style="color:${gold};font:30px Georgia,serif">&#10087;<br>&#10022;</td>
    <td align="center">${logo ? `<img src="${esc(logo)}" width="48" alt="LR" style="display:block;width:48px;height:auto;margin:0 auto;border:0;border-radius:50%">` : '<div style="font:36px Georgia,serif">LR</div>'}
    <div style="font:bold 31px Georgia,serif">LaxmanRekha</div>
    <div style="font:15px Georgia,serif;letter-spacing:3px">&mdash; Accessories &mdash;</div></td>
    <td width="15%" align="right" style="color:${gold};font:30px Georgia,serif">&#10022;<br>&#10087;</td></tr>`)}
  </td></tr>
  <tr><td class="pad" style="padding:24px 26px">${body}</td></tr>
  <tr><td bgcolor="${owner ? pink : dark}" align="center" style="padding:16px;color:${owner ? dark : '#F8D489'};font:17px Georgia,serif;border-top:3px solid ${gold};border-radius:0 0 14px 14px">
    ${owner ? 'Sent from your LaxmanRekha Accessories website.' : 'With Love,<br><strong>LaxmanRekha Accessories</strong>'}
  </td></tr>`, `max-width:600px;background:${ivory};border-radius:14px`)}
  <!--[if mso]></td></tr></table><![endif]--></td></tr>`)}
  </body></html>`;
}

export function renderEnquiryEmail(type, data) {
  const owner = type === 'owner';
  const items = data.lines;
  const productNames = items.map(item => item.product_name).join(', ');
  const subjectProduct = singleLine(productNames).slice(0, 160);
  const title = owner ? 'New Product Enquiry Received!' : 'Thank You!';
  const subject = owner
    ? `New ${items.length ? 'Product ' : ''}Enquiry | ${singleLine(data.name)}${subjectProduct ? ' – ' + subjectProduct : ''}`
    : `Thank You for Your Interest${subjectProduct ? ' in ' + subjectProduct : ''} | LaxmanRekha`;
  const phone = owner ? data.phone : data.storePhone;
  const whatsapp = whatsappLink(phone, owner
    ? `Hello ${data.name}, thank you for showing interest in ${productNames || 'our accessories'} from ${brand}. We have received your enquiry and would be happy to assist you.`
    : `Hello ${brand}! I’m following up on enquiry ${data.reference}.${items.length ? ' ' + items.map(item => item.product_name + ' × ' + item.quantity).join(', ') : ''}`);
  const shopping = httpsUrl('/');
  const admin = httpsUrl('/admin/enquiries?search=' + encodeURIComponent(data.reference));
  const reply = data.email ? 'mailto:' + encodeURIComponent(data.email) : '';
  const intro = owner
    ? `${data.name} has shown interest in ${productNames || 'your accessories'} through your ${brand} website.`
    : `Thank you for showing interest in ${productNames || 'our accessories'} from ${brand}. We are delighted to receive your enquiry and look forward to helping you find the perfect accessory.`;
  const next = 'Our team has received your enquiry and will get in touch with you to discuss product availability and the next steps. If you have any questions, feel free to contact us directly on WhatsApp.';
  const details = [
    ['Name', data.name], ['Email', data.email], ['Phone', phoneDisplay(data.phone)], ['Address', data.address],
    ['City', data.city], ['Enquiry reference', data.reference], ['Date and time', date.format(new Date(data.createdAt)) + ' IST'],
    ['Enquiry type', data.source.replaceAll('_', ' ')], ['Message', data.message],
  ].filter(([, value]) => value);
  const celebration = httpsUrl(process.env.EMAIL_CELEBRATION_URL || (process.env.VERCEL === '1' ? '/images/email-celebration.gif' : ''));
  const hero = table(`<tr><td valign="middle" style="text-align:${owner ? 'center' : 'left'};padding:4px 0 10px">
    <div aria-hidden="true" style="color:${burgundy};font:32px Georgia,serif;margin-bottom:4px">${owner ? '&#128276;' : '&#9825;'}</div>
    ${heading(!items.length && owner ? 'New Enquiry Received!' : title, 34)}
    ${owner ? '' : `<div style="margin-top:12px">${heading('Hi ' + esc(data.name) + ',')}</div>`}
    <p>${esc(intro)}</p></td>
    ${owner ? '' : `<td width="104" align="right" valign="top" style="padding:6px 0 6px 8px">
      ${celebration ? `<img src="${esc(celebration)}" width="96" height="96" alt="Festive gift and gold fireworks" style="width:96px;height:96px;border:0;border-radius:14px">`
        : '<div aria-hidden="true" style="font-size:29px;color:#9D5710">&#10024;<br>&#127873;</div>'}</td>`}
    </tr>`);
  const customerDetails = owner ? card('Customer Details', table(details.map(([label, value]) =>
    `<tr><td valign="top" style="padding:5px 8px 5px 0;border-bottom:1px solid ${border};color:${dark}"><strong>${label}</strong></td><td style="padding:5px 0;border-bottom:1px solid ${border};overflow-wrap:anywhere">${esc(value).replace(/\r?\n/g, '<br>')}</td></tr>`).join('')))
    : `<p style="margin:0 0 14px"><strong>Enquiry reference</strong> ${esc(data.reference)}</p>`;
  const body = hero + customerDetails + items.map(item => productCard(item, owner)).join('')
    + (owner ? '' : `<div style="padding:4px 4px 14px">${heading('What’s Next?')}<div style="margin-top:5px">${next}</div></div>`)
    + table(`<tr><td align="center" bgcolor="${pink}" style="border-radius:18px;padding:6px 10px">${button(owner ? '&#9742; &nbsp; Reply on WhatsApp' : '&#9742; &nbsp; Chat on WhatsApp', whatsapp)}</td></tr>`)
    + (owner ? button('Reply via Email', reply, 'gold') + button('View Enquiry in Admin Panel', admin, 'rose')
      : button('Continue Shopping', shopping, 'gold') + `<div style="text-align:center;color:${dark};font-weight:bold;font-size:14px;margin-top:18px">Safe Delivery &nbsp;&middot;&nbsp; Secure Packaging &nbsp;&middot;&nbsp; WhatsApp Support</div>`);
  const text = [
    title, owner ? '' : 'Hi ' + data.name + ',', intro,
    owner ? details.map(([label, value]) => label + ': ' + value).join('\n') : 'Enquiry reference: ' + data.reference,
    ...items.map(item => [
      item.product_name, item.category, price(item.unit_price_paise) + ' × ' + item.quantity,
      owner ? 'Estimated subtotal: ' + price(item.line_total_paise) : item.description,
      httpsUrl('/products/' + encodeURIComponent(item.product_slug)),
    ].filter(Boolean).join('\n')),
    owner ? '' : next, (owner ? 'Reply on WhatsApp: ' : 'Chat on WhatsApp: ') + whatsapp,
    owner ? [reply, admin].filter(Boolean).join('\n') : shopping,
    owner ? brand : 'Safe Delivery · Secure Packaging · WhatsApp Support\n\nWith Love,\n' + brand,
  ].filter(Boolean).join('\n\n');
  return { subject, html: layout(subject, body, owner), text, ...(owner && data.email ? { replyTo: data.email } : {}) };
}
