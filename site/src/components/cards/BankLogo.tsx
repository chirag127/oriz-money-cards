import { getBankBrand } from '@/lib/cards/brand-assets';

interface Props {
  readonly issuerId: string;
  readonly issuerName?: string;
  readonly decorative?: boolean;
}

export function BankLogo({ issuerId, issuerName, decorative = true }: Props) {
  const brand = getBankBrand(issuerId, issuerName);
  if (!brand) return null;

  return <span className="bank-logo"><img src={brand.src} width={brand.width} height={brand.height} alt={decorative ? '' : `${brand.name} logo`} loading="lazy" decoding="async" /></span>;
}
