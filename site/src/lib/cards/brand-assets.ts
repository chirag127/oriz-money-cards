import { BASE_PATH } from '@/lib/site';

export interface BankBrand {
  readonly name: string;
  readonly src: string;
  /** Nominal SVG dimensions, in pixels. */
  readonly width: number;
  readonly height: number;
  readonly sourceUrl: string;
  readonly license: string;
  readonly licenseUrl: string;
  readonly attribution: string;
  readonly trademarkNotice: string;
}

// Commons identifies these as simple text/geometry logos. That copyright status
// does not grant trademark rights or imply any affiliation with the issuer.
const trademarkNotice = 'The logo may be protected by trademark; its use does not imply affiliation or endorsement.';
const textLogoLicense = 'Public domain (Commons PD-textlogo; threshold of originality may vary by jurisdiction)';
const textLogoLicenseUrl = 'https://commons.wikimedia.org/wiki/Template:PD-textlogo';

const hdfc: BankBrand = {
  name: 'HDFC Bank',
  src: `${BASE_PATH}/brands/hdfc-bank.svg`,
  width: 289,
  height: 50,
  sourceUrl: 'https://commons.wikimedia.org/wiki/File:HDFC_Bank_Logo.svg',
  license: textLogoLicense,
  licenseUrl: textLogoLicenseUrl,
  attribution: 'HDFC Bank, via Wikimedia Commons',
  trademarkNotice,
};

const axis: BankBrand = {
  name: 'Axis Bank',
  src: `${BASE_PATH}/brands/axis-bank.svg`,
  width: 284,
  height: 77,
  sourceUrl: 'https://commons.wikimedia.org/wiki/File:AXISBank_Logo.svg',
  license: textLogoLicense,
  licenseUrl: textLogoLicenseUrl,
  attribution: 'Axis Bank logo; original uploader Perumalism, via Wikimedia Commons',
  trademarkNotice,
};

const icici: BankBrand = {
  name: 'ICICI Bank',
  src: `${BASE_PATH}/brands/icici-bank.svg`,
  width: 304,
  height: 61,
  sourceUrl: 'https://commons.wikimedia.org/wiki/File:ICICI_Bank_Logo.svg',
  license: textLogoLicense,
  licenseUrl: textLogoLicenseUrl,
  attribution: 'ICICI Bank, via Wikimedia Commons',
  trademarkNotice,
};

const sbi: BankBrand = {
  name: 'State Bank of India',
  src: `${BASE_PATH}/brands/state-bank-of-india.svg`,
  width: 378,
  height: 129,
  sourceUrl: 'https://commons.wikimedia.org/wiki/File:State_Bank_of_India.svg',
  license: textLogoLicense,
  licenseUrl: textLogoLicenseUrl,
  attribution: 'State Bank of India, via Wikimedia Commons',
  trademarkNotice,
};

const sbiCard: BankBrand = {
  name: 'SBI Card',
  src: `${BASE_PATH}/brands/sbi-card.svg`,
  width: 608,
  height: 120,
  sourceUrl: 'https://commons.wikimedia.org/wiki/File:SBI_Card_logo.svg',
  license: 'Commons file page labels this PD-textlogo; its structured data also lists CC BY-SA 4.0',
  licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
  attribution: 'SBI Card logo by Rupturestriker, via Wikimedia Commons; unchanged',
  trademarkNotice,
};

const brandsByIssuerId: Readonly<Record<string, BankBrand>> = {
  'hdfc-bank': hdfc,
  'axis-bank': axis,
  'icici-bank': icici,
  sbi,
  'sbi-card': sbiCard,
};

// Some catalog rows are keyed by a co-brand but name the underlying issuer.
const brandsByIssuerName: Readonly<Record<string, BankBrand>> = {
  'hdfc bank': hdfc,
  'axis bank': axis,
  'icici bank': icici,
  'state bank of india': sbi,
  sbi,
  'sbi card': sbiCard,
  'sbi cards and payment services ltd': sbiCard,
};

/** Return an identified issuer logo, or undefined when no sourced mark is available. */
export function getBankBrand(issuerId: string, issuerName?: string): BankBrand | undefined {
  if (Object.prototype.hasOwnProperty.call(brandsByIssuerId, issuerId)) return brandsByIssuerId[issuerId];
  const name = issuerName?.trim().toLowerCase();
  return name && Object.prototype.hasOwnProperty.call(brandsByIssuerName, name) ? brandsByIssuerName[name] : undefined;
}
