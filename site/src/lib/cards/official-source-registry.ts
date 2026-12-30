// Host identity is reviewed independently of the candidate source. The RBI
// directory directly links the canonical bank hosts below:
// https://www.rbi.org.in/scripts/banklinks.aspx
// Other hosts have their own primary-page evidence immediately above the entry.
// This is a host-identity check, not a claim that every page is current or that
// its contents establish a particular card's terms.
const issuerHosts: Readonly<Record<string, readonly string[]>> = {
  // The pre-existing HDFC importer policy: scripts/import-hdfc-research.ts
  // https://www.rbi.org.in/scripts/banklinks.aspx and https://www.hdfc.bank.in/credit-cards/swiggy-hdfc-bank-credit-card
  'hdfc-bank': ['hdfc.bank.in', 'www.hdfc.bank.in', 'v.hdfc.bank.in', 'hdfcbank.com', 'www.hdfcbank.com'],
  // https://www.abhyudaya.bank.in/English/Rupay-Debit-Card.aspx
  'abhyudaya-bank': ['www.abhyudaya.bank.in'],
  // https://www.adityabirlacapital.com/abcd/terms-conditions identifies ABCDL.
  'aditya-birla-capital-digital': ['www.adityabirlacapital.com'],
  // https://amco.bank.in/
  'amco-bank': ['amco.bank.in'],
  // https://www.americanexpress.com/in/charge-cards/gold-card/
  'american-express': ['www.americanexpress.com'],
  'american-express-india': ['www.americanexpress.com'],
  'airtel-payments-bank': ['www.airtelpayments.bank.in'],
  // https://apgb.bank.in/ identifies the non-www canonical host.
  'andhra-pradesh-grameena-bank': ['www.apgb.bank.in', 'apgb.bank.in'],
  // https://www.apna.bank.in/ identifies Apna Bank and links its debit card.
  'apna-sahakari-bank': ['www.apna.bank.in'],
  // https://www.oxymoney.com/general-terms-and-conditions/ identifies Appnit as the PPI issuer.
  'appnit-technologies': ['www.oxymoney.com'],
  'arunachal-pradesh-rural-bank': ['www.aprb.bank.in'],
  'assam-gramin-bank': ['agvb.bank.in'],
  'au-small-finance-bank': ['www.au.bank.in'],
  // https://avenuesai.com/instant-global-paytech identifies its Go Payments business.
  'avenuesai': ['avenuesai.com'],
  // https://campaign.axis.bank.in/generic/terms-and-conditions-generic-all.pdf
  'axis-bank': ['www.axisbank.com', 'www.axis.bank.in', 'campaign.axis.bank.in'],
  // https://bandhan.bank.in/personal/debit-card/avni-debit-card links both portals.
  'bandhan-bank': ['bandhan.bank.in', 'creditcards.bandhan.bank.in', 'delights.bandhan.bank.in'],
  'bank-of-baroda': ['bankofbaroda.bank.in'],
  'bank-of-india': ['bankofindia.bank.in'],
  'bank-of-maharashtra': ['bankofmaharashtra.bank.in'],
  'barclays-india': ['www.barclays.bank.in'],
  'bbk-india': ['bbkindia.bank.in'],
  // https://www.bharatbank.bank.in/atm_card.html
  'bharat-cooperative-bank': ['www.bharatbank.bank.in'],
  // https://bgb.bank.in/pmjdy-debit-card identifies the non-www host.
  'bihar-gramin-bank': ['www.bgb.bank.in', 'bgb.bank.in'],
  // https://www.bobcard.co.in/about-us
  'bobcard': ['www.bobcard.co.in'],
  'canara-bank': ['www.canarabank.bank.in'],
  'capital-small-finance-bank': ['www.capital.bank.in'],
  'central-bank-of-india': ['centralbank.bank.in'],
  'chhattisgarh-gramin-bank': ['www.cgb.bank.in'],
  // https://www.rbi.org.in/Scripts/ComplaintBank.aspx identifies Citibank N.A.'s India host.
  'citibank': ['www.citigroup.com', 'www.citigroup.citi.bank.in'],
  'citibank-india': ['www.citigroup.com'],
  // https://www.citizencredit.bank.in/rupay-debit-card
  'citizen-credit-bank': ['www.citizencredit.bank.in'],
  // https://www.cityunionbank.bank.in/csk-srh-mitc-kfs identifies the www host.
  'city-union-bank': ['cityunionbank.bank.in', 'www.cityunionbank.bank.in'],
  'coastal-local-area-bank': ['coastal.bank.in'],
  // https://www.cosmos.bank.in/product-details?id=61
  'cosmos-bank': ['www.cosmos.bank.in'],
  'csb-bank': ['www.csb.bank.in'],
  'dcb-bank': ['www.dcb.bank.in'],
  // https://www.dbs.bank.in/in/index/default.page links https://www.dbs.com/india/default.page.
  'dbs-bank-india': ['www.dbs.bank.in', 'www.dbs.com'],
  'deutsche-bank': ['www.deutsche.bank.in'],
  'deutsche-bank-india': ['www.deutsche.bank.in'],
  // https://dns.bank.in/services/debit-card identifies Dombivli Nagari Sahakari Bank.
  'dns-bank': ['dns.bank.in'],
  // https://in.dohabank.bank.in/personal-banking/savings-account/ identifies Doha Bank India.
  'doha-bank': ['in.dohabank.bank.in'],
  // https://dreampurse.in/ identifies Dreampurse Technologies as the PPI issuer.
  'dreampurse': ['dreampurse.in'],
  // https://delhimetrorail.com/digital-smart-card
  // https://new.delhimetrorail.com/en/national-common-mobility-card
  'dmrc': ['delhimetrorail.com', 'new.delhimetrorail.com'],
  // https://ebixcash.com/ebixcash-consumer/prepaid-card/
  'ebixcash': ['ebixcash.com'],
  // https://rbi.org.in/scripts/complaintppi.aspx identifies Ebix Payment Services as formerly Itz Cash Card.
  'itzcash': ['ebixcash.com'],
  'equitas-small-finance-bank': ['equitas.bank.in'],
  'esaf-small-finance-bank': ['www.esaf.bank.in'],
  'federal-bank': ['www.federal.bank.in'],
  // https://www.fino.bank.in/cards
  'fino-payments-bank': ['fino.bank.in', 'www.fino.bank.in'],
  'gujarat-gramin-bank': ['www.ggb.bank.in'],
  // https://gsc.bank.in/ identifies Gujarat State Co-operative Bank and its debit card.
  'gujarat-state-cooperative-bank': ['gsc.bank.in'],
  // https://www.hgb.bank.in/about identifies the renamed Sarva Haryana Gramin Bank.
  'haryana-gramin-bank': ['www.shgb.bank.in', 'www.hgb.bank.in'],
  'himachal-pradesh-gramin-bank': ['www.hpgb.bank.in'],
  // https://www.business.hsbc.bank.in/en-gb/products/business-debit-card
  // identifies HSBC's India business card services on this exact host.
  'hsbc-india': ['www.hsbc.bank.in', 'www.business.hsbc.bank.in'],
  'icici-bank': ['www.icicibank.com', 'www.icici.bank.in'],
  'idbi-bank': ['www.idbi.bank.in'],
  'idfc-first-bank': ['www.idfcfirst.bank.in'],
  // https://imoneypay.in/ identifies I Money Pay Private Limited and its PPI business.
  // https://rbi.org.in/scripts/complaintppi.aspx links its www site.
  'i-money-pay': ['imoneypay.in'],
  'india-post-payments-bank': ['ippbonline.bank.in'],
  // https://www.bsmartppi.com/TermsAndConditions.html identifies India Transact Services as Ongo's operator.
  'india-transact-services': ['www.bsmartppi.com'],
  // https://pygb.bank.in/ links the sponsor Indian Bank's legacy www host.
  'indian-bank': ['indianbank.bank.in', 'www.indianbank.in'],
  'indian-overseas-bank': ['www.iob.bank.in'],
  'indusind-bank': ['www.indusind.bank.in'],
  // https://jkb.bank.in/ links its rewards portal and identifies J&K Bank.
  'jammu-kashmir-bank': ['jkb.bank.in', 'rewards.jkb.bank.in'],
  'jk-bank': ['jkb.bank.in'],
  // https://jsblpune.bank.in/ identifies Janata Sahakari Bank, Pune.
  'janata-sahakari-bank-pune': ['jsblpune.bank.in'],
  'jana-small-finance-bank': ['www.jana.bank.in'],
  'jharkhand-gramin-bank': ['www.jrgbank.bank.in'],
  'jio-payments-bank': ['www.jiopayments.bank.in'],
  'karnataka-bank': ['www.karnatakabank.bank.in'],
  // https://karnatakagb.bank.in/contact
  'karnataka-grameena-bank': ['www.karnatakagb.bank.in', 'karnatakagb.bank.in'],
  'karur-vysya-bank': ['www.kvb.bank.in'],
  // https://kerala.bank.in/ identifies Kerala State Co-operative Bank.
  'kerala-bank': ['kerala.bank.in'],
  // https://kgb.bank.in/contact identifies Kerala Grameena Bank and its non-www host.
  'kerala-grameena-bank': ['www.kgb.bank.in', 'kgb.bank.in'],
  // RBI's bank directory links the Chennai branch of KEB Hana Bank.
  'keb-hana-bank': ['global.1qbank.com'],
  // https://kalupur.bank.in/about-us/ identifies Kalupur Commercial Co-operative Bank.
  'kalupur-bank': ['kalupur.bank.in'],
  // https://www.rbi.org.in/scripts/banklinks.aspx lists Krishna Bhima Samruddhi LAB.
  'krishna-bhima-samruddhi-lab': ['www.kbsbank.bank.in'],
  // https://www.kotak811.bank.in/debit-cards identifies Kotak Mahindra Bank.
  'kotak-mahindra-bank': ['www.kotak.com', 'www.kotak.bank.in', 'www.kotak811.bank.in'],
  // https://rbi.org.in/scripts/complaintppi.aspx links LivQuik's own site.
  'livquik': ['livquik.com'],
  // The RBI PPI directory links Manappuram Finance's own grievance page.
  // https://rbi.org.in/scripts/complaintppi.aspx
  'manappuram-finance-ppi': ['www.manappuram.com'],
  'maharashtra-gramin-bank': ['www.mahagramin.bank.in'],
  // https://mpgb.bank.in/ identifies Madhya Pradesh Gramin Bank.
  'madhya-pradesh-gramin-bank': ['www.mpgb.bank.in', 'mpgb.bank.in'],
  // https://manipurrural.bank.in/ identifies Manipur Rural Bank.
  'manipur-rural-bank': ['www.manipurrural.bank.in', 'manipurrural.bank.in'],
  // https://megrb.bank.in/ identifies Meghalaya Rural Bank.
  'meghalaya-rural-bank': ['www.meghalayaruralbank.bank.in', 'megrb.bank.in'],
  // https://mrb.bank.in/ identifies Mizoram Rural Bank, not Manipur Rural Bank.
  'mizoram-rural-bank': ['www.mrb.bank.in', 'mrb.bank.in'],
  'nagaland-rural-bank': ['www.nrb.bank.in'],
  // https://nainitalbank.bank.in/ identifies Nainital Bank.
  'nainital-bank': ['www.nainitalbank.bank.in', 'nainitalbank.bank.in'],
  // https://www.nkgsb.bank.in/company-profile.php
  'nkgsb-bank': ['www.nkgsb.bank.in'],
  'nsdl-payments-bank': ['nsdlpayments.bank.in'],
  // https://odishabank.bank.in/ identifies Odisha Grameen Bank.
  'odisha-grameen-bank': ['www.odishabank.bank.in', 'odishabank.bank.in'],
  'paytm-payments-bank': ['www.paytm.bank.in'],
  // https://payu.in/hexa-prepaid/ links PayU's developer host and describes its prepaid business.
  'payu': ['payu.in', 'devguide.payu.in'],
  // https://pnb.bank.in/PreQualified-Credit-Card.html links its credit-card portal.
  'pnb': ['pnb.bank.in', 'creditcard.pnb.bank.in'],
  // https://www.pinelabs.com/investor-relations links Pine Perks for PPI complaints;
  // https://www.pineperks.in/termsConditions identifies Pine Labs as the issuer.
  'pine-labs': ['www.pinelabs.com', 'www.pineperks.in'],
  // https://rbi.org.in/scripts/complaintppi.aspx links these issuers directly.
  'phonepe': ['www.phonepe.com'],
  'razorpay': ['razorpay.com'],
  // https://pygb.bank.in/ identifies Puducherry Grama Bank.
  'puducherry-grama-bank': ['www.pygb.bank.in', 'pygb.bank.in'],
  'punjab-and-sind-bank': ['punjabandsind.bank.in'],
  // https://www.rbi.org.in/Scripts/ComplaintBank.aspx links the bank's non-www host.
  'punjab-gramin-bank': ['www.pgb.bank.in', 'pgb.bank.in'],
  // https://rgb.bank.in/ identifies Rajasthan Gramin Bank.
  'rajasthan-gramin-bank': ['www.rgb.bank.in', 'rgb.bank.in'],
  // https://rscb.bank.in/Contact identifies Rajasthan State Co-operative Bank.
  'rajasthan-state-cooperative-bank': ['rscb.bank.in'],
  // https://www.rbl.bank.in/ serves its own assets from webassets.rbl.bank.in.
  'rbl-bank': ['www.rbl.bank.in', 'webassets.rbl.bank.in'],
  'sbi': ['sbi.bank.in'],
  // https://www.sbicard.com/en/personal/credit-cards.html
  'sbi-card': ['www.sbicard.com'],
  'sbm-bank-india': ['www.sbm.bank.in'],
  'shivalik-small-finance-bank': ['shivalik.bank.in'],
  // https://www.rbi.org.in/Scripts/ComplaintBank.aspx links Shinhan Bank's India host.
  'shinhan-bank': ['shinhanbankindia.bank.in'],
  // https://slice.bank.in/ links the bank's help center on this exact host.
  'slice-small-finance-bank': ['slice.bank.in', 'help.slice.bank.in'],
  // https://rbi.org.in/scripts/complaintppi.aspx links these PPI issuers.
  'smart-payment-solutions': ['www.payworldmoney.com'],
  'spice-money': ['www.spicemoney.com'],
  'premium-ebusiness-ventures': ['www.zokudo.com'],
  'obopay': ['www.obopay.com'],
  'mobikwik': ['www.mobikwik.com'],
  // https://rbi.org.in/scripts/complaintppi.aspx links Ola Financial Services to OlaMoney.
  'ola-financial-services': ['www.olamoney.com'],
  'south-indian-bank': ['www.southindianbank.bank.in'],
  'standard-chartered': ['www.sc.bank.in'],
  'suryoday-small-finance-bank': ['suryoday.bank.in'],
  // https://tngb.bank.in/ identifies Tamil Nadu Grama Bank.
  'tamil-nadu-grama-bank': ['www.tngb.bank.in', 'tngb.bank.in'],
  'tamilnad-mercantile-bank': ['www.tmb.bank.in'],
  'telangana-grameena-bank': ['www.tgb.bank.in'],
  'tripura-gramin-bank': ['www.tripuragramin.bank.in'],
  'uco-bank': ['www.uco.bank.in'],
  'ujjivan-small-finance-bank': ['www.ujjivansfb.bank.in'],
  'union-bank-of-india': ['www.unionbankonline.bank.in'],
  'utkarsh-small-finance-bank': ['www.utkarsh.bank.in'],
  'yes-bank': ['www.yes.bank.in'],
};

// Exact card/partner relationships from scripts/import-hdfc-research.ts. A
// partner is not authority for other cards. The bank's product pages also name
// these co-brands:
// https://www.hdfc.bank.in/credit-cards
// https://www.hdfc.bank.in/credit-cards/marriott-bonvoy-credit-card
// https://www.hdfc.bank.in/credit-cards/shoppers-stop-black-credit-card
// https://www.hdfc.bank.in/credit-cards/swiggy-hdfc-bank-credit-card
// https://www.hdfc.bank.in/credit-cards/services/fee-waiver-condition
const cardPartnerHosts: Readonly<Record<string, readonly string[]>> = {
  'hdfc-indianoil-credit-card': ['cx.indianoil.in'],
  'hdfc-marriott-bonvoy-credit-card': ['www.marriott.com'],
  'hdfc-shoppers-stop-credit-card': ['www.shoppersstop.com'],
  'hdfc-shoppers-stop-black-credit-card': ['www.shoppersstop.com'],
  'hdfc-swiggy-credit-card': ['www.swiggy.com'],
  'hdfc-swiggy-blck-credit-card': ['www.swiggy.com'],
  'hdfc-swiggy-ornge-credit-card': ['www.swiggy.com'],
  'hdfc-tata-neu-infinity-credit-card': ['www.tataneu.com'],
  'hdfc-tata-neu-plus-credit-card': ['www.tataneu.com'],
};

// A co-brand or subsidiary is authoritative only for the explicitly listed
// card identities, never for all products of the issuer or for another issuer.
const scopedPartnerHosts: Readonly<Record<string, readonly { host: string; cards: readonly string[] }[]>> = {
  // https://bankofbaroda.bank.in/subsidiaries
  // https://www.bobcard.co.in/about-us
  // https://www.bobcard.co.in/credit-card-types
  // https://www.bobcard.co.in/credit-card-types/assam-rifles-the-sentinel
  // https://www.bobcard.co.in/credit-card-types/indian-navy-varunah
  // https://www.bobcard.co.in/credit-card-types/pm-svanidhi
  // https://www.bobcard.co.in/credit-card-types/ujjivan-sfb-elite
  // https://www.bobcard.co.in/credit-card-types/ujjivan-sfb-platinum
  'bank-of-baroda': [{ host: 'www.bobcard.co.in', cards: [
    'bank-of-baroda-bobcard-cashback', 'bank-of-baroda-bobcard-corporate', 'bank-of-baroda-bobcard-easy',
    'bank-of-baroda-bobcard-empower', 'bank-of-baroda-bobcard-eterna', 'bank-of-baroda-bobcard-etihad-guest',
    'bank-of-baroda-bobcard-etihad-guest-premium', 'bank-of-baroda-bobcard-micro-enterprise',
    'bank-of-baroda-bobcard-one', 'bank-of-baroda-bobcard-premier', 'bank-of-baroda-bobcard-prime',
    'bank-of-baroda-bobcard-scapia', 'bank-of-baroda-bobcard-select', 'bank-of-baroda-bobcard-tiara',
    'bank-of-baroda-bobcard-uni-goldx', 'bank-of-baroda-bobcard-vikram', 'bank-of-baroda-bobcard-cma-one',
    'bank-of-baroda-bobcard-hpcl-energie', 'bank-of-baroda-bobcard-icai-exclusive',
    'bank-of-baroda-bobcard-icsi-diamond', 'bank-of-baroda-bobcard-yoddha', 'bank-of-baroda-bobcard-rakshamah',
    'bank-of-baroda-bobcard-varunah', 'bank-of-baroda-bobcard-irctc',
    'bank-of-baroda-bobcard-nainital-renaissance', 'bank-of-baroda-bobcard-pragati', 'bank-of-baroda-bobcard-snapdeal',
    'bank-of-baroda-bobcard-pm-svanidhi', 'bank-of-baroda-bobcard-the-sentinel',
    'bank-of-baroda-bobcard-ujjivan-sfb-elite', 'bank-of-baroda-bobcard-ujjivan-sfb-platinum',
    'bank-of-baroda-bobcard-varunah-plus', 'bank-of-baroda-bobcard-varunah-premium',
    'bob-corporate-credit-card', 'bob-easy-credit-card', 'bob-empower-credit-card', 'bob-eterna-credit-card',
    'bob-irctc-rupay-credit-card', 'bob-nainital-renaissance-credit-card', 'bob-premier-credit-card',
    'bob-rakshamah-coast-guard-credit-card', 'bob-select-credit-card', 'bob-sentinel-assam-rifles-credit-card',
    'bob-varunah-navy-credit-card', 'bob-vikram-veterans-credit-card', 'bob-yoddha-army-credit-card',
  ] }],
  // https://www.sbicard.com/sbi-card-en/assets/docs/pdf/who-we-are/media/sbi-card-factsheet/sbi-card-media-fact-sheet.pdf
  // https://www.sbicard.com/en/cardholder-agreement.page
  // https://www.sbicard.com/en/personal/digitized-membership-kits.page
  // https://www.sbicard.com/en/most-important-terms-and-conditions.page
  // SBI Card is a separate company from State Bank of India.
  'sbi': [{ host: 'www.sbicard.com', cards: [
    'sbi-card-elite-visa-credit-card', 'sbi-corporate-credit-card', 'sbi-platinum-credit-card',
    'air-india-sbi-platinum-credit-card', 'sbi-air-india-signature-credit-card', 'air-india-sbi-signature-credit-card',
    'apollo-sbi-credit-card', 'cashback-sbi-credit-card', 'fabindia-sbi-credit-card',
    'sbi-irctc-rupay-credit-card', 'sbi-irctc-premier-credit-card', 'irctc-sbi-card-premier',
    'irctc-sbi-rupay-credit-card', 'sbi-krisflyer-credit-card', 'krisflyer-sbi-credit-card', 'paytm-sbi-card',
    'sbi-reliance-credit-card', 'reliance-sbi-card', 'sbi-aurum-credit-card', 'sbi-pulse-credit-card',
    'sbi-miles-credit-card', 'shaurya-sbi-credit-card', 'simplyclick-sbi-credit-card', 'simplysave-sbi-credit-card',
    'sbi-simplyclick-credit-card', 'sbi-tata-neu-infinity-credit-card', 'tata-neu-infinity-sbi-credit-card',
    'sbi-tata-neu-plus-credit-card', 'tata-neu-plus-sbi-credit-card', 'sbi-titan-credit-card',
    'titan-sbi-credit-card', 'sbi-yatra-credit-card', 'sbi-card-apollo-select', 'sbi-card-aurum',
    'sbi-card-bpcl', 'sbi-card-bpcl-octane', 'sbi-card-club-vistara-prime', 'sbi-card-doctors',
    'sbi-card-eternal', 'sbi-card-etihad-guest', 'sbi-card-etihad-guest-sbi-premier-card', 'sbi-card-flipkart',
    'sbi-card-indigo', 'sbi-card-indigo-elite', 'sbi-card-krisflyer-apex', 'sbi-card-ola-money',
    'sbi-card-paytm-select', 'sbi-card-reliance-prime', 'sbi-card-elite', 'sbi-card-miles-elite',
    'sbi-card-miles-prime', 'sbi-card-unnati', 'sbi-card-shaurya', 'sbi-card-simplysave',
    'sbi-prime-credit-card', 'sbi-cashback-credit-card', 'sbi-elite-credit-card',
    'doctors-ima-sbi-credit-card', 'sbi-card-doctors-ima', 'sbi-card-bom-elite', 'sbi-card-bom-prime',
    'sbi-card-bom-simplysave', 'sbi-card-central-bank-of-india-elite-card', 'sbi-card-central-bank-of-india-simplysave',
    'sbi-card-city-union-bank-prime', 'sbi-card-karnataka-bank-prime', 'sbi-card-karur-vysya-bank-elite',
    'sbi-card-karur-vysya-bank-gold', 'sbi-card-karur-vysya-bank-prime', 'sbi-card-karur-vysya-bank-simplysave',
    'sbi-card-landmark', 'sbi-card-landmark-prime', 'sbi-card-landmark-select', 'sbi-card-psb-elite',
    'sbi-card-psb-prime', 'sbi-card-south-indian-bank-prime', 'sbi-card-uco-bank-elite', 'sbi-card-uco-bank-prime',
    'sbi-shaurya-select-credit-card', 'shaurya-select-sbi-credit-card',
  ] }],
  // https://www.sbicard.com/sbi-card-en/assets/media/images/personal/credit-cards/banking-partnership/bom-cards/bom-elite-tnc.pdf
  'bank-of-maharashtra': [{ host: 'www.sbicard.com', cards: [
    'bank-of-maharashtra-sbi-credit-elite', 'bank-of-maharashtra-sbi-credit-prime', 'bank-of-maharashtra-simplysave-sbi-credit',
  ] }],
  // https://www.sbicard.com/en/most-important-terms-and-conditions.page names the PSB variants.
  'punjab-and-sind-bank': [{ host: 'www.sbicard.com', cards: [
    'punjab-and-sind-bank-psb-sbi-card-elite', 'punjab-and-sind-bank-psb-sbi-card-prime',
    'punjab-and-sind-bank-psb-simplysave-sbi-card',
  ] }],
  // https://www.bobcard.co.in/credit-card-types/nainital-bank-renaissance
  'nainital-bank': [{ host: 'www.bobcard.co.in', cards: ['bobcard-nainital-bank-renaissance'] }],
  // https://bharatyatracard.com/terms-conditions identifies Pine Labs as the issuer;
  // https://www.pinelabs.com/media-analyst/flipkart-pine-labs-bharat-yatra-card names the co-brand.
  'pine-labs': [{ host: 'bharatyatracard.com', cards: [
    'pine-labs-bharat-yatra-rupay-card', 'pine-labs-flipkart-bharat-yatra-card',
  ] }],
  // https://www.sbicard.com/en/personal/digitized-membership-kits.page lists both PhonePe variants.
  // https://www.phonepe.com/credit-cards/phonepe-hdfc-credit-card/ names the HDFC variants.
  'phonepe': [
    { host: 'www.sbicard.com', cards: ['sbi-card-phonepe-purple', 'sbi-card-phonepe-select-black'] },
    { host: 'www.hdfc.bank.in', cards: ['hdfc-bank-phonepe-uno', 'hdfc-bank-phonepe-ultimo'] },
  ],
  // https://www.olamoney.com/images/pdf/OlaMoneyWallet_Card_CustomerTCs.pdf
  // identifies Ola Financial Services and its wallet-linked prepaid card.
  'ola-money': [{ host: 'www.olamoney.com', cards: ['olamoney-prepaid-card'] }],
  // https://www.dcb.bank.in/api/dcb/assets/2024-11/SOC-DCB-Niyo-Savings-Account.pdf
  // names the DCB Niyo Visa debit card; https://goniyo.com/dcb/faqs describes the partnership.
  // https://www.dcb.bank.in/api/dcb/assets/2025-10/KFS-for-DCB-Niyo-Secured-Credit-Card.pdf
  // identifies the Niyo credit card and its savings-account lien.
  'niyo': [{ host: 'www.dcb.bank.in', cards: ['dcb-niyo-debit-card', 'dcb-niyo-secured-credit-card'] }],
  // https://www.bobcard.co.in/credit-card-types/bobcard-scapia-credit-card identifies both networks.
  // https://www.axis.bank.in/docs/default-source/press-releases/axis-bank-and-scapia-launch-03-09-2026.pdf
  // identifies the distinct Axis Mastercard and RuPay co-brands.
  'scapia': [
    { host: 'www.bobcard.co.in', cards: ['bobcard-scapia-rupay', 'bobcard-scapia-visa'] },
    { host: 'www.axis.bank.in', cards: ['axis-bank-scapia-axis-mastercard', 'axis-bank-scapia-axis-rupay'] },
  ],
  // https://www.axis.bank.in/docs/default-source/default-document-library/credit-cards/axis-bank-supermoney-rupay-credit-card.pdf
  // https://www.kotak811.bank.in/credit-cards/811-super-money-credit-card
  'super-money': [
    { host: 'www.axis.bank.in', cards: ['axis-bank-supermoney-rupay'] },
    { host: 'www.kotak811.bank.in', cards: ['kotak811-super-money-credit-card'] },
  ],
  // RBL identifies its RazorpayX Purchase and T&E cards and links its own terms host:
  // https://www.rbl.bank.in/personal-banking/cards/commercial-cards/rbl-bank-razorpayx-corporate-purchase-card
  // https://www.rbl.bank.in/personal-banking/cards/commercial-cards/rbl-bank-razorpayx-corporate-t-and-e-card
  // https://razorpay.com/tnc/ serves assets from cdn.razorpay.com; its PPI terms
  // https://cdn.razorpay.com/static/assets/PPI/TnC-PPI.pdf identify Razorpay Technologies as issuer.
  'razorpay': [
    { host: 'www.rbl.bank.in', cards: ['rbl-bank-razorpayx-corporate-purchase-card', 'rbl-bank-razorpayx-corporate-te-card'] },
    { host: 'webassets.rbl.bank.in', cards: ['rbl-bank-razorpayx-corporate-purchase-card', 'rbl-bank-razorpayx-corporate-te-card'] },
    { host: 'cdn.razorpay.com', cards: ['razorpay-full-kyc-ppi-wallet', 'razorpay-gift-ppi'] },
  ],
  // https://gokiwi.in/cards/pnb/, https://gokiwi.in/cards/aubank/ and
  // https://gokiwi.in/cards/yesbank/ identify these Kiwi bank collaborations.
  // https://www.axis.bank.in/about-us/press-releases/axis-bank-partners-with-kiwi-to-bolster-credit-on-upi-accessibility-on-rupay-credit-cards
  'kiwi': [
    { host: 'gokiwi.in', cards: [
      'au-sfb-kosmo-kiwi', 'pnb-kiwi-co-branded-physical', 'pnb-kiwi-co-branded-virtual', 'yes-bank-kiwi-klick-rupay',
    ] },
    { host: 'www.axis.bank.in', cards: ['axis-bank-kwik'] },
  ],
  // https://www.getonecard.app/legal/federal_conditions/ identifies the Federal One card.
  'federal-bank': [
    { host: 'www.getonecard.app', cards: ['federal-bank-onecard-credit-card'] },
    // https://jupiter.money/edge-card-terms-conditions/ identifies Federal's Edge credit card;
    // https://jupiter.money/terms-and-conditions/ identifies the co-branded Visa debit card.
    { host: 'jupiter.money', cards: ['federal-bank-edge-credit-card', 'federal-bank-jupiter-debit-card'] },
  ],
  // https://jupiter.money/edge-csb-terms-conditions/ names the CSB variants;
  // https://jupiter.money/edge-card-terms-conditions/ names the Federal Edge card;
  // https://jupiter.money/terms-and-conditions/ identifies the co-branded Visa debit card;
  // https://jupiter.money/savings-account/ names the Jupiter Aurora metal debit card.
  'jupiter': [{ host: 'jupiter.money', cards: [
    'csb-jupiter-edge-plus-mastercard', 'csb-jupiter-edge-plus-rupay', 'csb-jupiter-edge-rupay',
    'jupiter-edge-csb-rupay-credit-card', 'federal-jupiter-edge-visa', 'federal-jupiter-visa-debit',
    'jupiter-federal-visa-debit-card', 'federal-jupiter-aurora-metal-debit',
  ] }],
  // OneCard's bank-specific terms identify these credit card partnerships.
  // https://www.getonecard.app/legal/bobcard_conditions/
  // https://www.getonecard.app/legal/csb_conditions/
  // https://www.getonecard.app/legal/federal_conditions/
  // https://www.getonecard.app/legal/sbm_conditions/
  // https://www.getonecard.app/legal/ib_conditions/
  // https://www.getonecard.app/ links South Indian Bank's corresponding terms.
  'onecard': [{ host: 'www.getonecard.app', cards: [
    'bobcard-onecard', 'csb-onecard', 'federal-onecard', 'federal-onecard-secured',
    'indian-bank-onecard', 'sbm-onecard', 'sbm-onecard-secured', 'south-indian-bank-onecard',
    'onecard-metal-visa-credit-card',
  ] }],
  // https://www.canarabank.bank.in/ links https://www.canararewardz.com/,
  // which links https://credit.canararewardz.com/content/terms-conditions for individual credit cards.
  'canara-bank': [{ host: 'credit.canararewardz.com', cards: [
    'canara-bank-mastercard-gold-credit-card', 'canara-bank-mastercard-gold-secured-credit-card',
    'canara-bank-mastercard-platinum-credit-card', 'canara-bank-mastercard-standard-credit-card',
    'canara-bank-mastercard-world-credit-card', 'canara-bank-rupay-classic-credit-card',
    'canara-bank-rupay-platinum-credit-card', 'canara-bank-rupay-platinum-secured-credit-card',
    'canara-bank-rupay-select-credit-card', 'canara-bank-rupay-select-secured-credit-card',
    'canara-bank-visa-classic-credit-card', 'canara-bank-visa-gold-credit-card',
    'canara-bank-visa-gold-secured-credit-card', 'canara-bank-visa-platinum-credit-card',
    'canara-bank-visa-signature-credit-card', 'canara-mastercard-world-credit-card',
    'canara-rupay-platinum-credit-card', 'canara-rupee-select-credit-card', 'canara-visa-classic-credit-card',
  ] }],
  // https://www.cosmos.bank.in/product-details?id=61 identifies COSMO Galgal's virtual RuPay debit card;
  // https://galgal.money/ identifies Cosmos Bank as the banking partner.
  'cosmos-bank': [{ host: 'galgal.money', cards: ['cosmos-bank-galgal-virtual-rupay-debit'] }],
  // https://www.pinelabs.com/terms-and-conditions/prepaid-instruments/branded-gift-cards/amazon-pay
  // identifies Pine Labs as issuer and Amazon Pay as co-brand for this gift card.
  'amazon-pay': [{ host: 'www.pinelabs.com', cards: ['amazon-pay-gift-prepaid-card'] }],
  // https://www.bharatbank.bank.in/atm_card.html links RuPay for these two variants.
  'bharat-cooperative-bank': [{ host: 'www.rupay.co.in', cards: [
    'bharat-cooperative-bank-rupay-classic-debit', 'bharat-cooperative-bank-rupay-platinum-debit',
  ] }],
  // https://www.cashfree.com/blog/reimagining-employee-benefits-with-open-loop-prepaid-infrastructure/
  // identifies the Pazcard relationship; https://www.pazcare.com/charges describes that card.
  'cashfree': [
    { host: 'www.cashfree.com', cards: ['cashfree-pazcard'] },
    { host: 'www.pazcare.com', cards: ['cashfree-pazcard'] },
  ],
  // https://forms.deutsche.bank.in/express-rewards/terms.html names eligible debit card variants.
  'deutsche-bank': [{ host: 'forms.deutsche.bank.in', cards: [
    'deutsche-bank-gold-debit', 'deutsche-bank-infinite-debit', 'deutsche-bank-platinum-debit', 'deutsche-bank-signature-debit',
  ] }],
  // https://www.bajajfinserv.in/gift-card identifies Bajaj Finance and its gift card.
  'bajaj-finance-ppi': [{ host: 'www.bajajfinserv.in', cards: ['bajaj-finance-bajaj-pay-gift-card'] }],
  // https://avenuesai.com/instant-global-paytech identifies the Go Payments business;
  // https://www.go.ooo/CardsUserTermsAndConditions identifies its GPR and gift cards and issuing banks.
  'avenuesai': [{ host: 'www.go.ooo', cards: [
    'go-payments-go-general-purpose-reloadable-card', 'go-payments-go-gift-card',
  ] }],
  // https://jupiter.money/jupiter-ppi-terms-and-conditions/ identifies Amica Payment Services.
  'amica-payment-services': [{ host: 'jupiter.money', cards: ['amica-payment-services-jupiter-wallet-ppi'] }],
  // https://www.prezzycard.co.in/terms-and-conditions/ identifies Euronet as issuer.
  'euronet-india': [{ host: 'www.prezzycard.co.in', cards: [
    'euronet-prezzy-gift-card', 'euronet-prezzy-plus-gift-card', 'euronet-prezzy-reloadable-card',
  ] }],
  // https://fi.money/debit-card identifies the Fi-Federal co-brand.
  'fi-money': [{ host: 'fi.money', cards: ['fi-federal-fi-federal-debit-card'] }],
  // https://www.axisbank.com/forward-together/migrate-credit-cards/transfer-citi-cashback-credit-card
  // Axis describes the migration of Citi Cash Back specifically, not all Citi products.
  'citibank': [{ host: 'www.axis.bank.in', cards: ['citibank-cash-back-credit-card'] }],
  'citibank-india': [{ host: 'www.axis.bank.in', cards: ['citi-cashback-credit-card'] }],
  // https://www.csb.bank.in/pdf/edge_csb_bank_credit_card_terms_and_conditions_2025.pdf
  // https://jupiter.money/edge-csb-terms-conditions/
  'csb-bank': [{ host: 'jupiter.money', cards: [
    'csb-bank-edge-rupay-credit-card', 'csb-bank-edge-plus-rupay-credit-card', 'csb-bank-edge-plus-mastercard-credit-card',
  ] }],
  // https://www.au.bank.in/personal-banking/credit-cards/cheq-au-credit-card
  // https://cheq.one/legal/credit-card-terms-and-conditions
  'cheq': [
    { host: 'www.au.bank.in', cards: ['au-small-finance-bank-cheq-au-credit-card'] },
    { host: 'cheq.one', cards: ['au-small-finance-bank-cheq-au-credit-card'] },
    { host: 'content.cheq.one', cards: ['au-small-finance-bank-cheq-au-credit-card'] },
  ],
  // https://www.airtelpayments.bank.in/social/news/delhi-metro-partners-with-airtel-payments-bank-to-launch-co-branded-rupay-on-the-go-ncmc-cards
  // https://www.icici.bank.in/about-us/article/news-icici-bank-launches-icici-bank-unifare-card-in-partnership-with-dmrc-20142506112656696
  // https://www.sbicard.com/en/cardholder-agreement.page names the Delhi Metro SBI Card.
  'dmrc': [
    { host: 'www.airtelpayments.bank.in', cards: ['airtel-payments-bank-dmrc-on-the-go-ncmc-debit', 'airtel-payments-bank-dmrc-on-the-go-ncmc-prepaid'] },
    { host: 'www.icici.bank.in', cards: ['icici-bank-unifare-delhi-metro-credit-card'] },
    { host: 'www.sbicard.com', cards: ['sbi-card-delhi-metro-credit-card'] },
  ],
};

/** Returns the exact unapproved host; unknown issuers, networks and hosts are not trusted. */
export function blockedOfficialHost(issuerId: string, cardId: string, url: string): string | null {
  const host = new URL(url).hostname.toLowerCase();
  const own = Object.prototype.hasOwnProperty;
  return (own.call(issuerHosts, issuerId) && issuerHosts[issuerId]?.includes(host)) ||
    (issuerId === 'hdfc-bank' && own.call(cardPartnerHosts, cardId) && cardPartnerHosts[cardId]?.includes(host)) ||
    (own.call(scopedPartnerHosts, issuerId) && scopedPartnerHosts[issuerId]?.some((partner) => partner.host === host && partner.cards.includes(cardId))) ? null : host;
}
