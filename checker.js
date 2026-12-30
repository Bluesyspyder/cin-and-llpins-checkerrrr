// Rules only. Nothing here touches the page.
const STATES = {AN:"Andaman and Nicobar",AP:"Andhra Pradesh",AR:"Arunachal Pradesh",AS:"Assam",BR:"Bihar",CH:"Chandigarh",CT:"Chhattisgarh",DD:"Daman and Diu",DL:"Delhi",DN:"Dadra and Nagar Haveli",GA:"Goa",GJ:"Gujarat",HP:"Himachal Pradesh",HR:"Haryana",JH:"Jharkhand",JK:"Jammu and Kashmir",KA:"Karnataka",KL:"Kerala",LD:"Lakshadweep",LH:"Ladakh",MH:"Maharashtra",ML:"Meghalaya",MN:"Manipur",MP:"Madhya Pradesh",MZ:"Mizoram",NL:"Nagaland",OD:"Odisha",OR:"Odisha",PB:"Punjab",PY:"Puducherry",RJ:"Rajasthan",SK:"Sikkim",TG:"Telangana",TS:"Telangana",TN:"Tamil Nadu",TR:"Tripura",UP:"Uttar Pradesh",UR:"Uttarakhand",UT:"Uttarakhand",WB:"West Bengal",PN:"Maharashtra (RoC Pune)",TZ:"Tamil Nadu (RoC Coimbatore)",DC:"Delhi (RoC Delhi-II)",MR:"Maharashtra (RoC Mumbai-II)",ME:"Maharashtra (RoC Nagpur)",UW:"Uttar Pradesh",WR:"West Bengal (RoC Kolkata-II)"};
const TYPES = {PLC:"Public limited company",PTC:"Private limited company",OPC:"One Person Company",NPL:"Not-for-profit (Section 8) company",GOI:"Union government company",SGC:"State government company",FTC:"Subsidiary of a foreign company",FLC:"Financial lease company",GAP:"Guarantee company (public)",GAT:"Guarantee company (private)",ULL:"Unlimited company (public)",ULT:"Unlimited company (private)"};

// Spaces, dots, every kind of dash and invisible characters
const JUNK = /[\s.\-\u2010-\u2015\u2212\p{Cf}]/gu; // \p{Cf} = invisible format characters

// a CIN typed in blocks, such as "U72200 DL2015 PTC123456"
const SPACED = /\b[LU] ?\d{5} ?[A-Z]{2} ?\d{4} ?[A-Z]{3} ?\d{6}\b/gi;
const LLPIN_WORD = /^[a-z]{3}[-\u2010-\u2015\u2212]?\d{4}$/i;
const looksLikeNumber = w => LLPIN_WORD.test(w) || (w.length >= 7 && /\d/.test(w) && /\p{L}/u.test(w));

// numbers typed with nothing between them
const CIN_SHAPE = /[LU]\d{5}[A-Z]{2}\d{4}[A-Z]{3}\d{6}/gi;
function unglue(chunk) {
  const long = t => t.replace(JUNK, "").length >= 7; // a shorter leftover is a typo, not a second number
  return chunk
    .replace(CIN_SHAPE, (m, at, all) => {
      const before = all.slice(0, at).split(/\s/).pop(), after = all.slice(at + m.length).split(/\s/)[0];
      return (long(before) ? " " : "") + m + (long(after) ? " " : "");
    })
    .replace(/(?<![\p{L}\d])(\p{L}{3}-?\d{4})(?=\p{L}{3}-?\d{4})/gu, "$1 ");
}

// One chunk of text -> the numbers in it, plus any words that were left out
function findNumbers(text) {
  const chunk = unglue(text), glued = chunk !== text;
  const whole = chunk.replace(JUNK, "");
  if (/^([LU]\d{5}[A-Z]{2}\d{4}[A-Z]{3}\d{6}|[A-Z]{3}\d{4})$/i.test(whole)) return [{raw: chunk, ignored: ""}];
  const words = chunk.replace(SPACED, m => m.replace(/ /g, "")).split(/[\s\/&():|]+/).filter(Boolean);
  const found = words.filter(looksLikeNumber);
  if (!found.length) return [{raw: chunk, ignored: ""}];
  const ignored = words.filter(w => !looksLikeNumber(w)).join(" ");
  return found.map(raw => ({raw, ignored, glued}));
}

function splitInput(text) {
  return text.split(/[\n,;\t]+/).map(c => c.trim()).filter(Boolean).flatMap(findNumbers);
}

function checkLLPIN(raw, v) {
  const r = {input: raw, kind: "LLP", errors: [], warnings: [], notes: [],
    details: {Listed: "Not applicable", State: "Not in an LLPIN", Year: "Not in an LLPIN", Type: "Limited Liability Partnership"}};
  const formatted = v.slice(0, 3) + "-" + v.slice(3);
  const typed = raw.trim().toUpperCase();
  if (!/[\-\u2010-\u2015\u2212]/.test(typed)) r.warnings.push("Hyphen missing. The usual form is " + formatted + ".");
  else if (typed !== formatted) r.notes.push("Read as " + formatted + ".");
  if (v.slice(3) === "0000") r.warnings.push("The serial number is 0000.");
  return r;
}

// swap look-alikes by position; offer the result only if it then passes every check
function suggestCIN(v, thisYear) {
  const digit = i => (i >= 1 && i <= 5) || (i >= 8 && i <= 11) || i >= 15;
  const fixed = [...v].map((c, i) => (digit(i) ? {O: "0", I: "1"}[c] : i && {0: "O", 1: "I"}[c]) || c).join("");
  return fixed !== v && checkCIN(fixed, fixed, thisYear).errors.length === 0 ? fixed : null;
}

function checkCIN(raw, v, thisYear) {
  const r = {input: raw, kind: "Company", errors: [], warnings: [], notes: [], details: {}};
  if (v !== raw.trim()) r.notes.push("Read as " + v + ".");
  if (/[^A-Z0-9]/.test(v)) r.errors.push("Only letters and digits are allowed.");
  if (v.length !== 21) {
    r.errors.push("A CIN has 21 characters; this has " + v.length + ".");
    return r;
  }
  const listing = v[0], industry = v.slice(1, 6), state = v.slice(6, 8),
        year = v.slice(8, 12), type = v.slice(12, 15), serial = v.slice(15);
  if (!/^[LU]$/.test(listing)) r.errors.push('Position 1 must be L or U, found "' + listing + '".');
  if (!/^\d{5}$/.test(industry)) r.errors.push('Positions 2-6 (industry code) must be digits, found "' + industry + '".');
  if (!STATES[state]) r.errors.push('Positions 7-8: "' + state + '" is not a known state code.');
  if (!/^\d{4}$/.test(year)) r.errors.push('Positions 9-12 (year) must be digits, found "' + year + '".');
  else if (+year < 1850 || +year > thisYear) r.errors.push("Positions 9-12: " + year + " is not a possible year of incorporation.");
  if (!TYPES[type]) r.errors.push('Positions 13-15: "' + type + '" is not a known company type.');
  if (!/^\d{6}$/.test(serial)) r.errors.push('Positions 16-21 (registration number) must be digits, found "' + serial + '".');
  else if (serial === "000000") r.warnings.push("The registration number is all zeros.");
  if (listing === "L" && ["PTC", "OPC", "ULT", "GAT"].includes(type)) r.warnings.push("Marked listed, but " + type + " is a private type.");
  const fix = r.errors.length && suggestCIN(v, thisYear);
  if (fix) r.errors.push("Did you mean " + fix + "? Check the source document.");
  r.details = {Listed: {L: "Listed", U: "Unlisted"}[listing], State: STATES[state], Year: /^\d{4}$/.test(year) ? year : undefined, Type: TYPES[type]};
  return r;
}

function checkOne(raw, thisYear = new Date().getFullYear()) {
  // capitalise a-z only: toUpperCase() alone turns some foreign letters into S or I
  const v = raw.replace(/[a-z]/g, c => c.toUpperCase()).replace(JUNK, "");
  let r;
  if (v.length > 40) return {input: raw.slice(0, 40) + "…", kind: "Unknown", status: "Invalid", errors: ["Too long to be a CIN or LLPIN (" + v.length + " characters)."], warnings: [], notes: [], details: {}};
  if (/^[A-Z]{3}\d{4}$/.test(v)) r = checkLLPIN(raw, v);
  else if (/^F\d{5}$/.test(v)) r = {input: raw, kind: "Unknown", errors: ["This looks like a foreign company number (FCRN), not a CIN or LLPIN."], warnings: [], notes: [], details: {}};
  else if (v.length >= 15 || /^[LU]\d{5}/.test(v)) r = checkCIN(raw, v, thisYear);
  else {
    r = {input: raw, kind: "Unknown", errors: ["Not a CIN (21 characters) or an LLPIN (like AAA-1234)."], warnings: [], notes: [], details: {}};
    // letter O or I typed for a digit in an LLPIN
    const fixed = v.slice(3).replace(/O/g, "0").replace(/I/g, "1");
    if (/^[A-Z]{3}[0-9OI]{4}$/.test(v)) r.errors.push("Did you mean " + v.slice(0, 3) + "-" + fixed + "? Check the source document.");
  }
  [...v].forEach((c, i) => {
    if (c.charCodeAt(0) > 127) r.errors.push("Character " + (i + 1) + ' ("' + c + '", U+' + c.charCodeAt(0).toString(16).toUpperCase().padStart(4, "0") + ") is not an English letter or digit.");
  });
  r.status = r.errors.length ? "Invalid" : r.warnings.length ? "Check" : "Format OK";
  return r;
}

function checkAll(text) {
  return splitInput(text).map(({raw, ignored, glued}) => {
    const r = checkOne(raw);
    if (glued) {
      r.warnings.push("Typed with no space or new line next to another number. Check where one ends and the next begins.");
      if (r.status === "Format OK") r.status = "Check";
    }
    if (ignored) r.notes.push("Other text on this line was not checked: " + ignored.slice(0, 80));
    return r;
  });
}

if (typeof module !== "undefined") module.exports = {splitInput, checkOne, checkAll};
