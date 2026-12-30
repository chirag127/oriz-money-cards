import { describe, expect, it } from 'vitest';
import { blockedOfficialHost } from '../../src/lib/cards/official-source-registry.ts';

describe('official source host authorization', () => {
  it.each([
    ['american-express', 'american-express-centurion-card', 'https://www.americanexpress.com/in/'],
    ['american-express-india', 'amex-gold-charge-card', 'https://www.americanexpress.com/in/charge-cards/gold-card/'],
    ['bank-of-india', 'boi-rupay-classic-debit-card', 'https://bankofindia.bank.in/prepaid-cards/cashit-card'],
    ['bank-of-baroda', 'bank-of-baroda-baroda-gift-card-physical', 'https://bankofbaroda.bank.in/'],
    ['axis-bank', 'axis-ace-credit-card', 'https://campaign.axis.bank.in/generic/terms-and-conditions-generic-all.pdf'],
    ['icici-bank', 'icici-bank-unifare-delhi-metro-credit-card', 'https://www.icici.bank.in/'],
    ['kotak-mahindra-bank', 'kotak-811-debit-card', 'https://www.kotak811.bank.in/debit-cards'],
    ['sbi', 'sbi-multicurrency-travel-prepaid-card', 'https://sbi.bank.in/'],
    ['sbi-card', 'sbi-card-elite', 'https://www.sbicard.com/en/personal/credit-cards.html'],
    ['fino-payments-bank', 'fino-prepaid-card', 'https://www.fino.bank.in/cards'],
    ['equitas-small-finance-bank', 'equitas-visa-international-signature-debit-card', 'https://equitas.bank.in/'],
    ['andhra-pradesh-grameena-bank', 'apgb-rupay-debit-card', 'https://apgb.bank.in/'],
    ['citizen-credit-bank', 'citizen-credit-bank-rupay-debit-card', 'https://www.citizencredit.bank.in/rupay-debit-card'],
    ['aditya-birla-capital-digital', 'aditya-birla-capital-digital-abcd-rupay-gift-card', 'https://www.adityabirlacapital.com/abcd/terms-conditions'],
    ['appnit-technologies', 'appnit-technologies-oxymoney-prepaid-card', 'https://www.oxymoney.com/general-terms-and-conditions/'],
    ['dreampurse', 'dreampurse-cred-wallet', 'https://dreampurse.in/'],
    ['dns-bank', 'dns-bank-rupay-multipurpose-debit', 'https://dns.bank.in/services/debit-card'],
    ['doha-bank', 'doha-bank-visa-platinum-debit-card', 'https://in.dohabank.bank.in/personal-banking/savings-account/'],
    ['dbs-bank-india', 'dbs-bank-india-card', 'https://www.dbs.com/india/default.page'],
    ['pnb', 'pnb-rupay-platinum-credit', 'https://creditcard.pnb.bank.in/types.html'],
    ['livquik', 'livquik-akudo', 'https://livquik.com/'],
    ['manappuram-finance-ppi', 'manappuram-finance-yes-bank-money-card', 'https://www.manappuram.com/others/feedback.html'],
    ['i-money-pay', 'i-money-pay-elite-gift-card', 'https://imoneypay.in/'],
    ['gujarat-state-cooperative-bank', 'gujarat-state-cooperative-bank-rupay-platinum-debit', 'https://gsc.bank.in/'],
    ['pine-labs', 'pine-labs-pine-perks-rupay-gift-card', 'https://www.pineperks.in/termsConditions'],
    ['pine-labs', 'pine-labs-employee-benefits-card', 'https://www.pinelabs.com/prepaid-solutions/employee-benefits'],
    ['phonepe', 'phonepe-gift-card', 'https://www.phonepe.com/'],
    ['razorpay', 'razorpay-gift-ppi', 'https://razorpay.com/'],
    ['india-transact-services', 'india-transact-services-ongo-gift-ppi-card', 'https://www.bsmartppi.com/TermsAndConditions.html'],
    ['avenuesai', 'go-payments-go-meal-card', 'https://avenuesai.com/instant-global-paytech'],
    ['ola-financial-services', 'ola-financial-services-olamoney-card-rupay', 'https://www.olamoney.com/'],
    ['payu', 'payu-hexa-cobrand-gpr-gift-card-program', 'https://payu.in/hexa-prepaid/'],
    ['payu', 'payu-citrus-ppi-prepaid-card', 'https://devguide.payu.in/'],
    ['kerala-grameena-bank', 'kerala-grameena-bank-rupay-debit-card', 'https://kgb.bank.in/contact'],
    ['punjab-gramin-bank', 'punjab-gramin-bank-rupay-debit', 'https://pgb.bank.in/'],
    ['citibank', 'citibank-citigold-debit-card', 'https://www.citigroup.citi.bank.in/ind/about-us'],
    ['shinhan-bank', 'shinhan-bank-classic-visa-debit', 'https://shinhanbankindia.bank.in/contact.html'],
    ['indian-bank', 'indian-bank-bharat-credit-card', 'https://www.indianbank.in/'],
    ['rbl-bank', 'rbl-bank-nova', 'https://webassets.rbl.bank.in/document/terms.pdf'],
    ['hsbc-india', 'hsbc-business-debit-card', 'https://www.business.hsbc.bank.in/en-gb/products/business-debit-card'],
    ['slice-small-finance-bank', 'slice-small-finance-bank-debit-card-digital-savings', 'https://help.slice.bank.in/support/home'],
    ['jammu-kashmir-bank', 'jkb-rupay-select-credit-card', 'https://rewards.jkb.bank.in/'],
    ['jk-bank', 'jk-bank-gold-credit-card', 'https://jkb.bank.in/'],
    ['haryana-gramin-bank', 'haryana-gramin-bank-rupay-debit-card', 'https://www.hgb.bank.in/about'],
    ['karnataka-grameena-bank', 'karnataka-grameena-bank-rupay-classic-debit', 'https://karnatakagb.bank.in/contact'],
    ['madhya-pradesh-gramin-bank', 'madhya-pradesh-gramin-bank-rupay-debit-card', 'https://mpgb.bank.in/'],
    ['manipur-rural-bank', 'manipur-rural-bank-atm-cum-rupay-debit-card', 'https://manipurrural.bank.in/'],
    ['meghalaya-rural-bank', 'meghalaya-rural-bank-classic-rupay-debit', 'https://megrb.bank.in/'],
    ['mizoram-rural-bank', 'mizoram-rural-bank-rupay-classic-debit', 'https://mrb.bank.in/'],
    ['odisha-grameen-bank', 'odisha-grameen-bank-rupay-classic-contactless-debit', 'https://odishabank.bank.in/'],
    ['puducherry-grama-bank', 'puducherry-grama-bank-rupay-classic', 'https://pygb.bank.in/'],
    ['tamil-nadu-grama-bank', 'tamil-nadu-grama-bank-rupay-gold-debit', 'https://tngb.bank.in/'],
    ['smart-payment-solutions', 'smart-payment-solutions-smart-paisa-card', 'https://www.payworldmoney.com/'],
    ['premium-ebusiness-ventures', 'zokudo-gpr-prepaid-card', 'https://www.zokudo.com/'],
  ])('accepts a reviewed issuer host for %s', (issuer, card, url) => {
    expect(blockedOfficialHost(issuer, card, url)).toBeNull();
  });

  it('normalizes case but blocks suffix spoofs, unreviewed subdomains and other issuers', () => {
    expect(blockedOfficialHost('axis-bank', 'axis-ace-credit-card', 'https://CAMPAIGN.AXIS.BANK.IN/terms')).toBeNull();
    expect(blockedOfficialHost('axis-bank', 'axis-ace-credit-card', 'https://campaign.axis.bank.in.evil.example/terms')).toBe('campaign.axis.bank.in.evil.example');
    expect(blockedOfficialHost('axis-bank', 'axis-ace-credit-card', 'https://evil.axis.bank.in/terms')).toBe('evil.axis.bank.in');
    expect(blockedOfficialHost('icici-bank', 'axis-ace-credit-card', 'https://www.axis.bank.in/')).toBe('www.axis.bank.in');
    expect(blockedOfficialHost('unknown', 'card', 'https://www.rbi.org.in/')).toBe('www.rbi.org.in');
    expect(blockedOfficialHost('bank-of-india', 'card', 'https://play.google.com/store/apps')).toBe('play.google.com');
    expect(blockedOfficialHost('sbi', 'sbi-simplymove-credit-card', 'https://www.sbicard.com/')).toBe('www.sbicard.com');
    expect(blockedOfficialHost('bank-of-baroda', 'bank-of-baroda-baroda-gift-card-physical', 'https://www.bobcard.co.in/')).toBe('www.bobcard.co.in');
    expect(blockedOfficialHost('mehsana-urban-bank', 'mehsana-urban-bank-rupay-classic-debit', 'https://muc.bank.in/')).toBe('muc.bank.in');
    expect(blockedOfficialHost('ring', 'ring-prepaid-card-2', 'https://ring.com/')).toBe('ring.com');
    expect(blockedOfficialHost('punjab-gramin-bank', 'pnb-pgb-veer-rupay-select-credit', 'https://x.com/')).toBe('x.com');
    expect(blockedOfficialHost('payu', 'payu-volo-health-payvider-rupay-prepaid', 'https://www.linkedin.com/')).toBe('www.linkedin.com');
    expect(blockedOfficialHost('ola-money', 'another-card', 'https://www.olamoney.com/')).toBe('www.olamoney.com');
    expect(blockedOfficialHost('rbl-bank', 'rbl-bank-nova', 'https://other.rbl.bank.in/')).toBe('other.rbl.bank.in');
    expect(blockedOfficialHost('karnataka-bank', 'karnataka-bank-moneyplant-rupay-classic-debit', 'https://d23wm3hwljelvs.cloudfront.net/')).toBe('d23wm3hwljelvs.cloudfront.net');
    expect(blockedOfficialHost('constructor', 'card', 'https://unknown.example/')).toBe('unknown.example');
    expect(blockedOfficialHost('__proto__', 'card', 'https://unknown.example/')).toBe('unknown.example');
    expect(blockedOfficialHost('hdfc-bank', 'constructor', 'https://unknown.example/')).toBe('unknown.example');
  });

  it.each([
    ['hdfc-bank', 'hdfc-swiggy-credit-card', 'www.swiggy.com', 'hdfc-millennia-credit-card'],
    ['bank-of-baroda', 'bank-of-baroda-bobcard-cashback', 'www.bobcard.co.in', 'bank-of-baroda-baroda-gift-card-physical'],
    ['sbi', 'sbi-simplyclick-credit-card', 'www.sbicard.com', 'sbi-multicurrency-travel-prepaid-card'],
    ['sbi', 'sbi-shaurya-select-credit-card', 'www.sbicard.com', 'sbi-simplymove-credit-card'],
    ['sbi', 'sbi-card-landmark-prime', 'www.sbicard.com', 'sbi-prepaid-card'],
    ['bank-of-baroda', 'bank-of-baroda-bobcard-the-sentinel', 'www.bobcard.co.in', 'bank-of-baroda-baroda-gift-card-physical'],
    ['bank-of-baroda', 'bob-varunah-navy-credit-card', 'www.bobcard.co.in', 'bank-of-baroda-baroda-gift-card-physical'],
    ['nainital-bank', 'bobcard-nainital-bank-renaissance', 'www.bobcard.co.in', 'nainital-bank-classic-rupay-debit-card'],
    ['punjab-and-sind-bank', 'punjab-and-sind-bank-psb-sbi-card-elite', 'www.sbicard.com', 'psb-rupay-platinum-debit-card'],
    ['pine-labs', 'pine-labs-flipkart-bharat-yatra-card', 'bharatyatracard.com', 'pine-labs-employee-benefits-card'],
    ['phonepe', 'sbi-card-phonepe-purple', 'www.sbicard.com', 'phonepe-gift-card'],
    ['phonepe', 'hdfc-bank-phonepe-uno', 'www.hdfc.bank.in', 'phonepe-gift-card'],
    ['phonepe', 'hdfc-bank-phonepe-ultimo', 'www.hdfc.bank.in', 'phonepe-gift-card'],
    ['ola-money', 'olamoney-prepaid-card', 'www.olamoney.com', 'another-card'],
    ['scapia', 'bobcard-scapia-rupay', 'www.bobcard.co.in', 'federal-bank-scapia-federal-rupay'],
    ['scapia', 'axis-bank-scapia-axis-mastercard', 'www.axis.bank.in', 'bobcard-scapia-visa'],
    ['scapia', 'axis-bank-scapia-axis-rupay', 'www.axis.bank.in', 'bobcard-scapia-rupay'],
    ['super-money', 'axis-bank-supermoney-rupay', 'www.axis.bank.in', 'kotak811-super-money-credit-card'],
    ['super-money', 'kotak811-super-money-credit-card', 'www.kotak811.bank.in', 'axis-bank-supermoney-rupay'],
    ['razorpay', 'rbl-bank-razorpayx-corporate-purchase-card', 'www.rbl.bank.in', 'yes-bank-razorpayx-corporate-card'],
    ['razorpay', 'rbl-bank-razorpayx-corporate-te-card', 'webassets.rbl.bank.in', 'yes-bank-razorpayx-corporate-card'],
    ['razorpay', 'razorpay-full-kyc-ppi-wallet', 'cdn.razorpay.com', 'yes-bank-razorpayx-corporate-card'],
    ['razorpay', 'razorpay-gift-ppi', 'cdn.razorpay.com', 'yes-bank-razorpayx-corporate-card'],
    ['niyo', 'dcb-niyo-debit-card', 'www.dcb.bank.in', 'yes-bank-niyo-credit-card'],
    ['niyo', 'dcb-niyo-secured-credit-card', 'www.dcb.bank.in', 'yes-bank-niyo-credit-card'],
    ['kiwi', 'au-sfb-kosmo-kiwi', 'gokiwi.in', 'axis-bank-kwik'],
    ['kiwi', 'pnb-kiwi-co-branded-virtual', 'gokiwi.in', 'axis-bank-kwik'],
    ['kiwi', 'axis-bank-kwik', 'www.axis.bank.in', 'au-sfb-kosmo-kiwi'],
    ['federal-bank', 'federal-bank-onecard-credit-card', 'www.getonecard.app', 'federal-bank-edge-credit-card'],
    ['federal-bank', 'federal-bank-edge-credit-card', 'jupiter.money', 'federal-bank-onecard-credit-card'],
    ['federal-bank', 'federal-bank-jupiter-debit-card', 'jupiter.money', 'federal-bank-onecard-credit-card'],
    ['jupiter', 'federal-jupiter-visa-debit', 'jupiter.money', 'jupiter-edge-plus-visa-credit-card'],
    ['jupiter', 'federal-jupiter-aurora-metal-debit', 'jupiter.money', 'jupiter-federal-rupay-debit-card'],
    ['jupiter', 'csb-jupiter-edge-plus-mastercard', 'jupiter.money', 'jupiter-edge-plus-visa-credit-card'],
    ['onecard', 'bobcard-onecard', 'www.getonecard.app', 'onecard-prepaid'],
    ['onecard', 'indian-bank-onecard', 'www.getonecard.app', 'onecard-prepaid'],
    ['citibank', 'citibank-cash-back-credit-card', 'www.axis.bank.in', 'citibank-commercial-corporate-card'],
    ['citibank-india', 'citi-cashback-credit-card', 'www.axis.bank.in', 'citi-first-citizen-credit-card'],
    ['csb-bank', 'csb-bank-edge-rupay-credit-card', 'jupiter.money', 'csb-bank-rupay-classic-debit-card'],
    ['canara-bank', 'canara-bank-mastercard-gold-credit-card', 'credit.canararewardz.com', 'canara-bank-visa-corporate-credit-card'],
    ['cosmos-bank', 'cosmos-bank-galgal-virtual-rupay-debit', 'galgal.money', 'cosmos-bank-rupay-platinum-contactless-debit'],
    ['amazon-pay', 'amazon-pay-gift-prepaid-card', 'www.pinelabs.com', 'amazon-pay-icici-prepaid-card'],
    ['bharat-cooperative-bank', 'bharat-cooperative-bank-rupay-classic-debit', 'www.rupay.co.in', 'bharat-cooperative-bank-bharat-champs-debit'],
    ['cashfree', 'cashfree-pazcard', 'www.pazcare.com', 'another-card'],
    ['cashfree', 'cashfree-pazcard', 'www.cashfree.com', 'another-card'],
    ['deutsche-bank', 'deutsche-bank-platinum-debit', 'forms.deutsche.bank.in', 'deutsche-bank-classic-debit'],
    ['bajaj-finance-ppi', 'bajaj-finance-bajaj-pay-gift-card', 'www.bajajfinserv.in', 'bajaj-finance-bajaj-pay-transit-card-ncmc'],
    ['avenuesai', 'go-payments-go-gift-card', 'www.go.ooo', 'hdfc-bank-phoenix-gift-card'],
    ['amica-payment-services', 'amica-payment-services-jupiter-wallet-ppi', 'jupiter.money', 'another-wallet'],
    ['euronet-india', 'euronet-prezzy-gift-card', 'www.prezzycard.co.in', 'another-prepaid-card'],
    ['fi-money', 'fi-federal-fi-federal-debit-card', 'fi.money', 'another-debit-card'],
    ['bank-of-maharashtra', 'bank-of-maharashtra-sbi-credit-elite', 'www.sbicard.com', 'another-debit-card'],
    ['cheq', 'au-small-finance-bank-cheq-au-credit-card', 'content.cheq.one', 'another-cheq-card'],
    ['dmrc', 'airtel-payments-bank-dmrc-on-the-go-ncmc-debit', 'www.airtelpayments.bank.in', 'dmrc-smart-card'],
    ['dmrc', 'icici-bank-unifare-delhi-metro-credit-card', 'www.icici.bank.in', 'dmrc-smart-card'],
    ['dmrc', 'sbi-card-delhi-metro-credit-card', 'www.sbicard.com', 'dmrc-smart-card'],
  ])('limits partner %s/%s to its reviewed card', (issuer, card, host, unrelatedCard) => {
    const url = `https://${host}/terms`;
    expect(blockedOfficialHost(issuer, card, url)).toBeNull();
    expect(blockedOfficialHost(issuer, unrelatedCard, url)).toBe(host);
    expect(blockedOfficialHost('unrelated-issuer', card, url)).toBe(host);
  });

  it('does not elevate a payment network or archive to issuer authority', () => {
    expect(blockedOfficialHost('equitas-small-finance-bank', 'equitas-visa-international-signature-debit-card', 'https://www.visa.co.in/')).toBe('www.visa.co.in');
    expect(blockedOfficialHost('eroute-technologies', 'eroute-omnicard-corporate-card', 'https://web.archive.org/web/2026/https://omnicard.in/')).toBe('web.archive.org');
  });
});
