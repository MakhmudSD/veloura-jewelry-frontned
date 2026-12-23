/** The legacy catalog flags are listing metadata, not verified scarcity or offer terms. */
export function listingOptions(listing: { productLimited?: boolean; productBarter?: boolean }): string[] {
  const result: string[] = [];
  if (listing.productLimited === true) result.push('Listing marked limited (unverified)');
  if (listing.productBarter === true) result.push('Barter listed (unverified)');
  return result;
}

export function isRingListing(category?: string): boolean {
  return category === 'RING' || category === 'WEDDING_RING';
}
export function requestedRingSize(value: string): number | null {
  if (!/^(?:[1-9]|1[0-9]|2[0-4])$/.test(value)) return null;
  return Number(value);
}
