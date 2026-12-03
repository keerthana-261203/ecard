export function buildCardShareData(origin, slug, name) {
  const url = new URL('/c/' + encodeURIComponent(slug), origin).toString();
  const label = name || 'My ECard';
  const message = label + "'s ECard: " + url;
  return {
    url,
    whatsapp: 'https://wa.me/?text=' + encodeURIComponent(message),
    email: 'mailto:?subject=' + encodeURIComponent(label + "'s ECard") + '&body=' + encodeURIComponent(message),
    sms: 'sms:?body=' + encodeURIComponent(message),
    native: { title: label + ' - ECard', text: 'View my digital business card', url },
  };
}
