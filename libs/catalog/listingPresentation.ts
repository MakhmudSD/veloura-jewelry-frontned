/** The legacy catalog flags are listing metadata, not verified scarcity or offer terms. */
export function listingOptions(listing: { productLimited?: boolean; productBarter?: boolean }): string[] {
  const result: string[] = [];
  if (listing.productLimited === true) result.push('Listing marked limited (unverified)');
  if (listing.productBarter === true) result.push('Barter listed (unverified)');
  return result;
}
