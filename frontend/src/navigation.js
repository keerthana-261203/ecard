export function cardSaveReturnPath(slug) {
  return '/c/' + encodeURIComponent(slug) + '?continueSave=1';
}

export function savedConnectionPath(id) {
  return '/connections#saved-' + encodeURIComponent(id);
}

export function authSwitchPath({ register, templateId, returnTo }) {
  const params = new URLSearchParams();
  if (templateId) params.set('template', templateId);
  if (returnTo) params.set('returnTo', returnTo);
  const query = params.toString();
  return (register ? '/login' : '/signup') + (query ? '?' + query : '');
}
