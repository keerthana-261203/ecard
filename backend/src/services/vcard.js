const controlChars = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;

export function escapeVCardText(value) {
  return String(value ?? '')
    .replace(controlChars, '')
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/([,;])/g, '\\$1');
}

function foldLine(line, limit = 75) {
  let output = '';
  let bytes = 0;
  for (const character of line) {
    const size = Buffer.byteLength(character, 'utf8');
    if (bytes + size > limit) {
      output += '\r\n ';
      bytes = 1;
    }
    output += character;
    bytes += size;
  }
  return output;
}

function safeHttpUrl(value) {
  if (!value) return '';
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : '';
  } catch { return ''; }
}

export function buildVCard(profile = {}) {
  const name = String(profile.name ?? '').trim();
  const lines = ['BEGIN:VCARD', 'VERSION:3.0'];
  if (name) {
    lines.push('FN:' + escapeVCardText(name));
    lines.push('N:' + escapeVCardText(name) + ';;;;');
  }
  if (profile.phone?.trim()) lines.push('TEL;TYPE=CELL,VOICE:' + escapeVCardText(profile.phone.trim()));
  if (profile.email?.trim()) lines.push('EMAIL;TYPE=INTERNET:' + escapeVCardText(profile.email.trim()));
  if (profile.company?.trim()) lines.push('ORG:' + escapeVCardText(profile.company.trim()));
  if (profile.title?.trim()) lines.push('TITLE:' + escapeVCardText(profile.title.trim()));
  const website = safeHttpUrl(profile.website?.trim());
  if (website) lines.push('URL:' + escapeVCardText(website));
  if (profile.location?.trim()) lines.push('ADR;TYPE=WORK:;;' + escapeVCardText(profile.location.trim()) + ';;;;');
  lines.push('END:VCARD');
  return lines.map(line => foldLine(line)).join('\r\n') + '\r\n';
}

export function safeVCardFilename(name) {
  const cleaned = String(name ?? '')
    .normalize('NFC')
    .replace(controlChars, '')
    .replace(/[<>:"|?*]/g, '')
    .replace(/[\\/]/g, '')
    .replace(/^[. ]+|[. ]+$/g, '')
    .trim()
    .replace(/\.vcf$/i, '')
    .slice(0, 100);
  return (cleaned || 'ecard-contact') + '.vcf';
}

export function vCardContentDisposition(name) {
  const filename = safeVCardFilename(name);
  const fallback = filename.normalize('NFKD').replace(/[^\x20-\x7E]/g, '').replace(/["\\;]/g, '_') || 'ecard-contact.vcf';
  const encoded = encodeURIComponent(filename).replace(/['()*]/g, character => '%' + character.charCodeAt(0).toString(16).toUpperCase());
  return "attachment; filename=\"" + fallback + "\"; filename*=UTF-8''" + encoded;
}
