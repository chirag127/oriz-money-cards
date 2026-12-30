export interface FeaturedCard {
  readonly cardId: string;
  readonly name: string;
  readonly productUrl: string;
  readonly illustration: 'waves' | 'orbit' | 'steps';
}

/** Featured catalog identities and their official product pages, not artwork sources. */
export const FEATURED_CARDS: readonly FeaturedCard[] = [
  {
    cardId: 'hdfc-millennia-credit-card',
    name: 'Millennia',
    productUrl: 'https://www.hdfc.bank.in/credit-cards/millennia-credit-card',
    illustration: 'waves',
  },
  {
    cardId: 'hdfc-regalia-gold-credit-card',
    name: 'Regalia Gold',
    productUrl: 'https://www.hdfc.bank.in/credit-cards/regalia-gold-credit-card',
    illustration: 'orbit',
  },
  {
    cardId: 'hdfc-diners-black-credit-card',
    name: 'Diners Club Black Metal',
    productUrl: 'https://www.hdfc.bank.in/credit-cards/diners-club-black-metal-edition-credit-card',
    illustration: 'steps',
  },
];

export function getFeaturedCard(cardId: string): FeaturedCard | undefined {
  return FEATURED_CARDS.find((card) => card.cardId === cardId);
}
