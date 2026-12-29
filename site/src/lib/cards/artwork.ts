export interface CardArtworkSource {
  readonly cardId: string;
  readonly name: string;
  readonly src: string;
  readonly width: number;
  readonly height: number;
  readonly alt: string;
  readonly variant: string;
  readonly productUrl: string;
  readonly sourceUrl: string;
  readonly attribution: string;
  readonly retrievedOn: string;
  readonly rightsNote: string;
}

/** Locally stored issuer artwork, identified on the matching official product page.
 * These assets are not covered by the site's MIT licence.
 */
export const CARD_ARTWORK: readonly CardArtworkSource[] = [
  {
    cardId: 'hdfc-millennia-credit-card',
    name: 'Millennia',
    src: '/money/cards/images/hdfc-millennia.png',
    width: 266,
    height: 220,
    alt: 'HDFC Bank Millennia credit card: blue face, Mastercard World variant',
    variant: 'Millennia credit card — Mastercard World artwork',
    productUrl: 'https://www.hdfc.bank.in/credit-cards/millennia-credit-card',
    sourceUrl: 'https://www.hdfc.bank.in/content/dam/hdfcbankpws/in/en/personal-banking/calculators/millennia-credit-card-savings-calculator/millennia_Card_Facia.png',
    attribution: 'HDFC Bank',
    retrievedOn: '2026-12-29',
    rightsNote: 'Issuer artwork for product identification; rights remain with the respective owners. No open licence is asserted.',
  },
  {
    cardId: 'hdfc-regalia-gold-credit-card',
    name: 'Regalia Gold',
    src: '/money/cards/images/hdfc-regalia-gold.png',
    width: 274,
    height: 228,
    alt: 'HDFC Bank Regalia Gold credit card: brown and gold face, Mastercard World variant',
    variant: 'Regalia Gold credit card — Mastercard World artwork',
    productUrl: 'https://www.hdfc.bank.in/credit-cards/regalia-gold-credit-card',
    sourceUrl: 'https://www.hdfc.bank.in/content/dam/hdfcbankpws/in/en/personal-banking/calculators/regalia-gold-loan-calculator/facie-regalia-gold.png',
    attribution: 'HDFC Bank',
    retrievedOn: '2026-12-29',
    rightsNote: 'Issuer artwork for product identification; rights remain with the respective owners. No open licence is asserted.',
  },
  {
    cardId: 'hdfc-diners-black-credit-card',
    name: 'Diners Club Black Metal',
    src: '/money/cards/images/hdfc-diners-club-black-metal.png',
    width: 280,
    height: 223,
    alt: 'HDFC Bank Diners Club Black Metal Edition credit card: black face with a globe design',
    variant: 'Diners Club Black Metal Edition credit card',
    productUrl: 'https://www.hdfc.bank.in/credit-cards/diners-club-black-metal-edition-credit-card',
    sourceUrl: 'https://www.hdfc.bank.in/content/dam/hdfcbankpws/in/en/personal-banking/calculators/diners-black-metal-credit-card-calculator/diner_black_metal_fascia.png',
    attribution: 'HDFC Bank',
    retrievedOn: '2026-12-29',
    rightsNote: 'Issuer artwork for product identification; rights remain with the respective owners. No open licence is asserted.',
  },
];

export function getCardArtwork(cardId: string): CardArtworkSource | undefined {
  return CARD_ARTWORK.find((artwork) => artwork.cardId === cardId);
}
