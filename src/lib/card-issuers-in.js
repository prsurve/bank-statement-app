import { aliasRe } from "./invest-platforms-in.js";

/* Registry of Indian credit card issuers. To add one, add a line to ISSUERS (see the README,
   "Adding a card issuer").

   { id, name, patterns, bank, cardNames, cobrands }
     patterns   RegExps for the issuer's name as it appears in narrations (brand, bank, product)
     bank       RegExps for the full bank-name phrase ("hdfc bank"): the only thing that makes a bare
                NEFT/IMPS with no card wording a low-confidence candidate
     cardNames  names that are themselves a card-payment marker ("sbi card", "bobcard", "onecard")
     cobrands   co-brand cards that map to this issuer (Amazon Pay ICICI, Flipkart Axis, ...)
   UPI handles ("name@hdfcbank") are stripped before matching, so a handle never counts as an issuer. */

const S = "[\\s._-]*";
const re = (src) => new RegExp(`(?:^|[^a-z])(?:${src})(?![a-z])`);
const co = (src) => re(src.replace(/ /g, S));
const issuer = (id, name, { brand = [], bank = [], cardNames = [], extra = [], cobrands = [] }) => ({
  id, name, aliases: [...brand, ...bank, ...cardNames],
  patterns: [...[...brand, ...bank, ...cardNames].map(aliasRe), ...extra],
  bank: bank.map(aliasRe),
  cardNames: cardNames.map(aliasRe),
  cobrands: cobrands.map(co),
});

export const ISSUERS = [
  issuer("hdfc", "HDFC Bank", { brand: ["hdfc"], bank: ["hdfc bank", "hdfcbank"], cardNames: ["hdfc card", "hdfc cc", "hdfc credit card", "hdfccc", "diners club", "infinia", "regalia", "millennia"], cobrands: ["swiggy hdfc", "tata neu", "tata neu infinity", "bharat hdfc", "indianoil hdfc", "marriott bonvoy hdfc", "6e rewards hdfc"] }),
  issuer("icici", "ICICI Bank", { brand: ["icici"], bank: ["icici bank", "icicibank"], cardNames: ["icici card", "icici cc", "icici credit card", "sapphiro", "rubyx", "coral card"], cobrands: ["amazon pay icici", "amazon icici", "makemytrip icici", "mmt icici", "hpcl icici", "emirates icici"] }),
  issuer("sbi_card", "SBI Card", { brand: ["sbi cards", "sbi cpsl", "sbi card and payment"], cardNames: ["sbi card", "sbicard", "sbi credit card", "sbi cc", "simplyclick", "simplysave"], cobrands: ["irctc sbi", "bpcl sbi", "paytm sbi", "yatra sbi", "air india sbi", "cashback sbi", "club vistara sbi", "ola money sbi"] }),
  issuer("axis", "Axis Bank (incl. Citi)", { brand: ["axis"], bank: ["axis bank", "axisbank"], cardNames: ["axis card", "axis cc", "axis credit card", "magnus"], extra: [re("citi(?:[\\s._-]*bank)?")], cobrands: ["flipkart axis", "airtel axis", "indianoil axis", "ioc axis", "myzone axis", "vistara axis", "citi premiermiles", "citi rewards", "ace axis"] }),
  issuer("kotak", "Kotak Mahindra Bank", { brand: ["kotak"], bank: ["kotak mahindra bank", "kotak bank", "kotakbank"], cardNames: ["kotak card", "kotak cc", "kotak credit card"], cobrands: ["myntra kotak", "league kotak", "zen kotak"] }),
  issuer("amex", "American Express", { brand: ["amex", "american express", "americanexpress"], cardNames: ["amex card", "amex cc"] }),
  issuer("indusind", "IndusInd Bank", { brand: ["indusind"], bank: ["indusind bank", "indusindbank"], cardNames: ["indusind card", "indusind credit card"], cobrands: ["legend indusind", "tata indusind", "eazydiner indusind"] }),
  issuer("yes", "Yes Bank", { bank: ["yes bank", "yesbank"], cardNames: ["yes card", "yes credit card"], cobrands: ["yes first", "yes kiwi", "yes prosperity"] }),
  issuer("rbl", "RBL Bank", { brand: ["rbl"], bank: ["rbl bank", "rblbank"], cardNames: ["rbl card", "rbl credit card"], cobrands: ["bajaj finserv rbl", "bajaj rbl", "shoprite rbl", "paisabazaar rbl"] }),
  issuer("idfc_first", "IDFC First Bank", { brand: ["idfc first", "idfcfirst"], bank: ["idfc first bank", "idfc bank"], cardNames: ["idfc card", "idfc first card"], cobrands: ["wow card", "first wow", "first millennia", "first select"] }),
  issuer("au", "AU Small Finance Bank", { brand: ["au small finance", "au sfb", "aubank"], bank: ["au small finance bank", "au bank"], cardNames: ["au card", "au credit card"], cobrands: ["lit au", "altura au", "zenith au"] }),
  issuer("hsbc", "HSBC", { brand: ["hsbc"], bank: ["hsbc bank"], cardNames: ["hsbc card", "hsbc credit card"], cobrands: ["hsbc live+", "hsbc premier"] }),
  issuer("scb", "Standard Chartered", { brand: ["standard chartered", "stanchart"], bank: ["standard chartered bank"], cardNames: ["sc card", "standard chartered card", "stanchart card"], cobrands: ["ultimate sc", "manhattan sc", "smart sc"] }),
  issuer("federal", "Federal Bank", { brand: ["federal"], bank: ["federal bank", "federalbank"], cardNames: ["federal card", "federal credit card"], cobrands: ["signet federal", "celesta federal", "imperio federal"] }),
  issuer("bob", "Bank of Baroda (BOBCARD)", { brand: ["bobcard", "bob card"], bank: ["bank of baroda", "bankofbaroda"], cardNames: ["bobcard", "bob card", "bob credit card"], cobrands: ["easy bob", "premier bob", "snapdeal bob"] }),
  issuer("canara", "Canara Bank", { bank: ["canara bank", "canarabank"], cardNames: ["canara card", "canara credit card"] }),
  issuer("union", "Union Bank", { bank: ["union bank", "union bank of india"], cardNames: ["union card", "union credit card"] }),
  issuer("pnb", "Punjab National Bank", { brand: ["pnb"], bank: ["punjab national bank", "pnb bank"], cardNames: ["pnb card", "pnb credit card"] }),
  issuer("idbi", "IDBI Bank", { brand: ["idbi"], bank: ["idbi bank", "idbibank"], cardNames: ["idbi card", "idbi credit card"] }),
  issuer("onecard", "OneCard (FPL)", { brand: ["onecard", "one card", "fpl technologies", "fplt", "fpl tech"], cardNames: ["onecard", "one card"] }),
  issuer("scapia", "Scapia", { brand: ["scapia"], cardNames: ["scapia card"] }),
  issuer("jupiter", "Jupiter", { brand: ["jupiter money", "edge csb"], cardNames: ["jupiter card", "jupiter edge"] }),
  issuer("uni", "Uni", { brand: ["uni cards", "getuni", "uni card", "unicard", "uni pay later"], cardNames: ["uni card", "uni cards", "unicard"] }),
  issuer("slice", "Slice", { brand: ["slice card", "slice cc", "slice it", "sliceit", "slice bill"], cardNames: ["slice card", "slice cc"] }),
  issuer("kiwi", "Kiwi", { brand: ["getkiwi", "kiwi card", "kiwi cc", "kiwi app"], cardNames: ["kiwi card", "kiwi cc"] }),
];
