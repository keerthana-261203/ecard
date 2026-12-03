const CARD_STATUSES = new Set(['draft', 'saved', 'published']);

/** Validate the shape used by My Cards without changing server-owned records. */
export function partitionCards(cards) {
  if (!Array.isArray(cards)) throw new Error('Your cards could not be displayed. Refresh the page and try again.');
  const saved = [];
  const drafts = [];
  for (const card of cards) {
    if (!card || typeof card !== 'object' || Array.isArray(card) || !card._id) {
      throw new Error('A card record could not be displayed. Your data is unchanged; refresh the page or contact support.');
    }
    if (!CARD_STATUSES.has(card.status)) {
      throw new Error('A card has an unsupported status and could not be displayed. Your data is unchanged; contact support.');
    }
    (card.status === 'draft' ? drafts : saved).push(card);
  }
  return { saved, drafts };
}
