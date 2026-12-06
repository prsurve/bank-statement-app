/* Registry of Indian investment platforms, fund houses and products.
   To add a platform, add one entry to REGISTRY (see "Adding an investment platform" in the README).

   Entry: { id, name, kind, aliases, patterns, weak?, type?, gateway? }
     kind     broker | mf_platform | intermediary | amc | other_investment
     aliases  human-readable names (documentation, and the input for broker()/other())
     patterns RegExps tested against the lower-cased narration. Always use the (^|[^a-z]) ... (?![a-z])
              word-boundary form (the helpers below do) so "kite" never matches inside another word.
     weak     patterns that are too ambiguous to trust alone (confidence "low")
     type     for other_investment: nps | ppf_ssy | gold | fd_rd | bonds | p2p | us_stocks
     gateway  payment gateways (BillDesk, Razorpay...): only count when a platform also appears. */

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const SEP = "[\\s._-]*";
const bounded = (src) => new RegExp(`(?:^|[^a-z])(?:${src})(?![a-z])`);
export const aliasRe = (alias) => bounded(alias.trim().split(/\s+/).map(escapeRe).join(SEP));

const AMC_SUFFIX = `(?:mutual${SEP}funds?|mutual|mf|amc|asset${SEP}(?:manage\\w*|mgmt)|fund${SEP}house|funds?${SEP}manage\\w*)`;
/** AMC brands only count when followed by a fund-house word ("HDFC" alone is a bank). */
const amc = (id, name, brands, extra = []) => ({
  id, name, kind: "amc", aliases: brands,
  patterns: [...brands.map((b) => bounded(`(?:${b.replace(/ /g, SEP)})${SEP}${AMC_SUFFIX}`)), ...extra],
});
const broker = (id, name, aliases, patterns = []) => ({ id, name, kind: "broker", aliases, patterns: [...aliases.map(aliasRe), ...patterns] });
const mfp = (id, name, aliases, patterns = []) => ({ id, name, kind: "mf_platform", aliases, patterns: [...aliases.map(aliasRe), ...patterns] });
const inter = (id, name, aliases, patterns = [], extra = {}) => ({ id, name, kind: "intermediary", aliases, patterns: [...aliases.map(aliasRe), ...patterns], ...extra });
const other = (id, name, type, aliases, patterns = [], weak = []) => ({ id, name, kind: "other_investment", type, aliases, patterns: [...aliases.map(aliasRe), ...patterns], weak });

export const REGISTRY = [
  /* ---------- specific / hybrid entries first (they must win over their generic parents) ---------- */
  mfp("zerodha_coin", "Zerodha Coin", ["zerodha coin"], [/(?:^|[^a-z])(?:coin)(?![a-z]).{0,15}zerodha|zerodha.{0,15}(?:^|[^a-z])coin(?![a-z])/]),
  amc("groww_amc", "Groww Mutual Fund", [], [/(?:^|[^a-z])groww[\s._-]*(?:mutual[\s._-]*fund|asset[\s._-]*management|amc)(?![a-z])/]),
  mfp("groww_mf", "Groww MF", [], [/groww.{0,20}(?:^|[^a-z])(?:mf|mutual|sip)(?![a-z])|(?:^|[^a-z])(?:mf|mutual|sip)(?![a-z]).{0,20}groww/]),
  mfp("paytm_money_mf", "Paytm Money MF", [], [/paytm[\s._-]*money.{0,20}(?:^|[^a-z])(?:mf|mutual|sip)(?![a-z])|(?:^|[^a-z])(?:mf|mutual|sip)(?![a-z]).{0,20}paytm[\s._-]*money/]),
  mfp("indmoney_mf", "INDmoney MF", [], [/(?:indmoney|ind[\s._-]*money).{0,20}(?:^|[^a-z])(?:mf|mutual|sip)(?![a-z])|(?:^|[^a-z])(?:mf|mutual|sip)(?![a-z]).{0,20}(?:indmoney|ind[\s._-]*money)/]),
  other("indmoney_us", "INDmoney US", "us_stocks", [], [/(?:indmoney|ind[\s._-]*money|indstocks)[\s._-]*(?:us|usa|global)(?![a-z])/]),
  amc("samco_amc", "Samco Mutual Fund", ["samco"]),
  amc("jm_amc", "JM Financial Mutual Fund", ["jm financial", "jm"]),
  amc("motilal_amc", "Motilal Oswal Mutual Fund", ["motilal oswal"]),
  amc("edelweiss_amc", "Edelweiss Mutual Fund", ["edelweiss"]),
  amc("mirae_amc", "Mirae Asset Mutual Fund", ["mirae asset"], [/(?:^|[^a-z])mirae[\s._-]*asset(?![a-z])(?![\s._-]*(?:capital|sharekhan|securities))/]),

  /* ---------- MF platforms ---------- */
  mfp("kuvera", "Kuvera", ["kuvera"]),
  mfp("etmoney", "ET Money", ["et money", "etmoney"]),
  mfp("scripbox", "Scripbox", ["scripbox"]),
  mfp("smallcase", "Smallcase", ["smallcase"]),
  mfp("fundsindia", "FundsIndia", ["fundsindia", "funds india"]),
  mfp("phonepe_wealth", "PhonePe Wealth", ["phonepe wealth", "phonepe mutual"]),
  mfp("mf_central", "MF Central", ["mf central", "mfcentral"]),

  /* ---------- intermediaries that carry mutual-fund money (an MF route by themselves) ---------- */
  inter("bse_star", "BSE StAR MF / ICCL", ["bse star", "bsestar", "star mf", "iccl", "indian clearing corp", "indian clearing corporation", "clearing corporation of india"], [/(?:^|[^a-z])clearing[\s._-]*corp(?![a-z])/, /indian[\s._-]*clearing/]), // also the glued, truncated "INDIANCLEARI NG" some banks print
  inter("nse_nmf", "NSE NMF / NSCCL", ["nse nmf", "nse clearing", "nsccl", "nscl", "nse mf", "nmf ii", "national securities clearing"]),
  inter("mfu", "MF Utilities (MFU)", ["mf utilities", "mfu", "mf utility"]),
  inter("cams", "CAMS", ["cams", "camsonline", "computer age management"]),
  inter("kfintech", "KFintech / Karvy", ["kfintech", "kfin technologies", "karvy"]),
  inter("npci_mandate", "NPCI e-mandate", ["npci", "e-mandate", "emandate", "e mandate", "enach"], [], { marker: true }),

  /* ---------- payment gateways: never an investment on their own ---------- */
  inter("billdesk", "BillDesk", ["billdesk", "bill desk"], [/(?:^|[^a-z])bd[-\s]/, /billdk/], { gateway: true }),
  inter("razorpay", "Razorpay", ["razorpay", "rzp"], [], { gateway: true }),
  inter("cashfree", "Cashfree", ["cashfree"], [], { gateway: true }),
  inter("payu", "PayU", ["payu", "pay u"], [], { gateway: true }),
  inter("digio", "Digio", ["digio"], [], { gateway: true }),

  /* ---------- brokers ---------- */
  broker("zerodha", "Zerodha", ["zerodha", "zerodha broking"]),
  broker("groww", "Groww", ["groww", "groww invest", "groww invest tech"]),
  broker("upstox", "Upstox", ["upstox", "rksv"]),
  broker("angel_one", "Angel One", ["angel one", "angelone", "angel broking"]),
  broker("dhan", "Dhan", ["raise securities", "dhan co"], [/(?:^|[^a-z])dhan(?![a-z]).{0,15}(?:securities|broking|trading)/]),
  broker("fivepaisa", "5paisa", ["5paisa", "5 paisa"]),
  broker("fyers", "Fyers", ["fyers"]),
  broker("paytm_money", "Paytm Money", ["paytm money"]),
  broker("alice_blue", "Alice Blue", ["alice blue"]),
  broker("mstock", "mStock", ["mstock", "mirae asset capital markets"]),
  broker("samco", "Samco", ["samco securities", "samco broking", "samco"]),
  broker("finvasia", "Finvasia / Shoonya", ["finvasia", "shoonya"]),
  broker("indmoney", "INDmoney", ["indmoney", "indstocks", "ind money"]),
  broker("icici_direct", "ICICI Direct", ["icici direct", "icicidirect", "icici securities"]),
  broker("hdfc_sec", "HDFC Securities", ["hdfc sec", "hdfc securities", "hdfcsec"], [/(?:^|[^a-z])hsl(?![a-z]).{0,30}(?:^|[^a-z])(?:sec|securities|broking|ltd|limited)(?![a-z])/]),
  broker("kotak_sec", "Kotak Securities", ["kotak securities", "kotak neo"]),
  broker("axis_direct", "Axis Direct", ["axis direct", "axis securities"]),
  broker("sbi_sec", "SBI Securities", ["sbi securities", "sbicap", "sbi cap securities"]),
  broker("motilal_broker", "Motilal Oswal", ["motilal oswal"]),
  broker("sharekhan", "Sharekhan", ["sharekhan"]),
  broker("iifl_sec", "IIFL Securities", ["iifl securities", "iifl sec"]),
  broker("nuvama", "Nuvama / Edelweiss Broking", ["nuvama", "edelweiss broking", "edelweiss securities"]),
  broker("geojit", "Geojit", ["geojit"]),
  broker("jm_broker", "JM Financial", ["jm financial"]),

  /* ---------- AMCs (SEBI-registered fund houses) ---------- */
  amc("sbi_amc", "SBI Mutual Fund", ["sbi"], [/(?:^|[^a-z])sbimf(?![a-z])/]),
  amc("hdfc_amc", "HDFC Mutual Fund", ["hdfc"], [/(?:^|[^a-z])hdfcmf(?![a-z])/]),
  amc("icici_pru_amc", "ICICI Prudential Mutual Fund", ["icici pru(?:dential)?", "icici"], [/(?:^|[^a-z])ipru(?:dential)?[\s._-]*mf(?![a-z])/]),
  amc("nippon_amc", "Nippon India Mutual Fund", ["nippon(?:[\\s._-]*ind(?:ia)?)?", "reliance"], [/(?:^|[^a-z])nippon[\s._-]*india(?![a-z])/]),
  amc("axis_amc", "Axis Mutual Fund", ["axis"]),
  amc("kotak_amc", "Kotak Mutual Fund", ["kotak(?:[\\s._-]*mahindra)?"]),
  amc("absl_amc", "Aditya Birla Sun Life Mutual Fund", ["aditya birla(?:[\\s._-]*sun[\\s._-]*life)?", "absl", "birla sun life"]),
  amc("uti_amc", "UTI Mutual Fund", ["uti"]),
  amc("dsp_amc", "DSP Mutual Fund", ["dsp"], [/(?:^|[^a-z])dsp[\s._-]*blackrock(?![a-z])/]),
  amc("tata_amc", "Tata Mutual Fund", ["tata"]),
  amc("ppfas_amc", "PPFAS (Parag Parikh)", [], [/(?:^|[^a-z])(?:ppfas|parag[\s._-]*parikh)(?![a-z])/]),
  amc("quant_amc", "Quant Mutual Fund", ["quant"]),
  amc("bandhan_amc", "Bandhan Mutual Fund", ["bandhan", "idfc"]),
  amc("canara_robeco_amc", "Canara Robeco Mutual Fund", [], [/(?:^|[^a-z])canara[\s._-]*robeco(?![a-z])/]),
  amc("franklin_amc", "Franklin Templeton", [], [/(?:^|[^a-z])franklin[\s._-]*(?:templeton|india)(?![a-z])/]),
  amc("invesco_amc", "Invesco Mutual Fund", ["invesco"]),
  amc("hsbc_amc", "HSBC Mutual Fund", ["hsbc"]),
  amc("sundaram_amc", "Sundaram Mutual Fund", ["sundaram"]),
  amc("lic_amc", "LIC Mutual Fund", ["lic"]),
  amc("baroda_bnp_amc", "Baroda BNP Paribas Mutual Fund", ["baroda(?:[\\s._-]*bnp(?:[\\s._-]*paribas)?)?"], [/(?:^|[^a-z])baroda[\s._-]*bnp(?![a-z])/]),
  amc("whiteoak_amc", "WhiteOak Capital Mutual Fund", [], [/(?:^|[^a-z])whiteoak(?![a-z])/]),
  amc("navi_amc", "Navi Mutual Fund", ["navi"]),
  amc("zerodha_amc", "Zerodha Mutual Fund", ["zerodha"]),
  amc("union_amc", "Union Mutual Fund", ["union"]),
  amc("mahindra_manulife_amc", "Mahindra Manulife Mutual Fund", [], [/(?:^|[^a-z])mahindra[\s._-]*manulife(?![a-z])/]),
  amc("pgim_amc", "PGIM India Mutual Fund", ["pgim(?:[\\s._-]*india)?"]),
  amc("boi_amc", "Bank of India Mutual Fund", ["bank[\\s._-]*of[\\s._-]*india", "boi"]),
  amc("helios_amc", "Helios Mutual Fund", ["helios"]),
  amc("old_bridge_amc", "Old Bridge Mutual Fund", [], [/(?:^|[^a-z])old[\s._-]*bridge(?![a-z])/]),
  amc("three60_amc", "360 ONE Mutual Fund", ["360[\\s._-]*one"]),
  amc("iti_amc", "ITI Mutual Fund", ["iti"]),
  amc("quantum_amc", "Quantum Mutual Fund", ["quantum"]),
  amc("shriram_amc", "Shriram Mutual Fund", ["shriram"]),
  amc("trust_amc", "Trust Mutual Fund", ["trust"]),
  amc("nj_amc", "NJ Mutual Fund", ["nj"]),
  amc("taurus_amc", "Taurus Mutual Fund", ["taurus"]),
  amc("bajaj_finserv_amc", "Bajaj Finserv Mutual Fund", ["bajaj finserv"]),

  /* ---------- other investments ---------- */
  other("nps", "NPS", "nps", ["nps trust", "national pension", "protean", "nsdl cra", "kfintech cra", "pran"],
    [/(?:^|[^a-z])nps(?![a-z]).{0,25}(?:^|[^a-z])(?:contribution|tier|cra|trust|pran|deposit|protean)(?![a-z])/, /(?:^|[^a-z])cra(?![a-z]).{0,20}(?:^|[^a-z])nps(?![a-z])/],
    [bounded("nps")]),
  other("ppf", "PPF", "ppf_ssy", ["ppf", "public provident fund"]),
  other("ssy", "Sukanya Samriddhi", "ppf_ssy", ["sukanya", "ssy", "sukanya samriddhi"]),
  other("fd_rd", "FD / RD", "fd_rd", ["recurring deposit", "fixed deposit", "term deposit"], [/(?:^|[^a-z])(?:fd|rd)[\s._-]*(?:booking|book|creation|opening|inst|installment|instalment)(?![a-z])/]),
  other("sgb", "Sovereign Gold Bond", "gold", ["sovereign gold", "sgb"]),
  other("digital_gold", "Digital gold", "gold", ["safegold", "mmtc pamp", "mmtc-pamp", "augmont", "digital gold"]),
  other("rbi_retail", "RBI Retail Direct", "bonds", ["rbi retail direct", "rbi retail", "retail direct"]),
  other("p2p", "P2P lending", "p2p", ["lendenclub", "lenden club", "faircent", "lendbox", "liquiloans"]),
  other("bonds", "Bond platforms", "bonds", ["wint wealth", "goldenpi", "grip invest", "gripinvest", "bondsindia"]),
  other("us_stocks", "US stocks", "us_stocks", ["vested finance", "vestedfinance", "stockal"]),
];
