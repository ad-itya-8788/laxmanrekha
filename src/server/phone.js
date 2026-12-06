export function normalizePhone(input) {
  let digits = String(input ?? '').replace(/\D/g, '');
  if (!digits) return null;
  if (digits.startsWith('00')) digits = digits.slice(2);

  if (digits.length === 10) {
    if (!/^[6-9]/.test(digits)) return null;
    digits = '91' + digits;
  } else if (digits.length === 11 && digits.startsWith('0')) {
    const local = digits.slice(1);
    if (!/^[6-9]/.test(local)) return null;
    digits = '91' + local;
  } else if (digits.length === 12 && digits.startsWith('91')) {
    if (!/^[6-9]/.test(digits.slice(2))) return null;
  }

  return /^\d{10,15}$/.test(digits) ? digits : null;
}

export function phoneDisplay(phone) {
  const digits = String(phone ?? '');
  if (digits.startsWith('91') && digits.length === 12) return '+91 ' + digits.slice(2);
  return digits ? '+' + digits : '';
}

export function whatsappLink(number, message) {
  return 'https://wa.me/' + String(number).replace(/\D/g, '') + '?text=' + encodeURIComponent(message);
}
