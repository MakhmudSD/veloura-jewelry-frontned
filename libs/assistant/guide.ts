/** Deterministic help content. No external calls, product claims, or synthetic AI answers. */
export const MAX_GUIDE_TEXT = 1000;

export function guideReply(question: string): string {
  const q = question.trim().toLowerCase();
  if (/\b(size|sizing|fit|measure)\b/.test(q)) return 'For sizing, measure an existing piece that fits comfortably, then compare with the measurements on the product detail page. Ask the store through its profile if you are unsure.';
  if (/\b(care|clean|polish|tarnish|water)\b/.test(q)) return 'Care depends on the material. Check the product description and ask the store before using cleaning products. Keep your pieces dry and stored separately when possible.';
  if (/\b(order|delivery|shipping|payment|checkout|return|refund)\b/.test(q)) return 'Check My Orders for existing order records and Customer Service for delivery or return questions. Checkout is a demo order flow; no payment is processed. Do not enter card details.';
  if (/\b(ring|necklace|earring|bracelet|jewel|jewelry|product|collection|price|brand|shop|gift)\b/.test(q)) return 'Open Products to browse the catalog by category, price, or brand. Product details show the available information; confirm price and availability there rather than relying on this guide.';
  return 'This is a fixed shopping guide, not live AI. I can point you to the Products catalog, sizing and care guidance, My Orders, or Customer Service. Which would help?';
}

export function guideQuestion(body: unknown): string | null {
  if (!body || typeof body !== 'object') return null;
  const messages = (body as { messages?: unknown }).messages;
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > 24) return null;
  for (const message of messages) {
    if (!message || !['user', 'assistant'].includes(message.role) ||
        typeof message.content !== 'string' || message.content.length > MAX_GUIDE_TEXT) return null;
  }
  // Older clients append an empty assistant placeholder. Never reinterpret a system role.
  const latest = [...messages].reverse().find(message => message.role === 'user');
  const question = latest?.content.trim();
  return question || null;
}
