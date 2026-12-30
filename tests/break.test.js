const test = require("node:test");
const assert = require("node:assert");
const {checkOne, checkAll} = require("../checker.js");

const CIN = "L17110MH1973PLC019786", LLP = "AAA-1234";
const one = s => checkOne(s, 2026);
const why = r => [...r.errors, ...r.warnings].join(" ");
const inputs = s => checkAll(s).map(r => r.status);
const bothOK = s => assert.deepStrictEqual(inputs(s), ["Format OK", "Format OK"]);

test("length: one character short", () => assert.match(why(one(CIN.slice(0, -1))), /has 20/));
test("length: one character extra", () => assert.match(why(one(CIN + "1")), /has 22/));
test("length: CIN cut off at 14 characters says length", () => assert.match(why(one(CIN.slice(0, 14))), /has 14/));
test("length: LLPIN with a fifth digit", () => assert.strictEqual(one("AAA-12345").status, "Invalid"));

test("look-alike: O for 0 in a CIN is rejected", () => assert.strictEqual(one(CIN.replace("019786", "O19786")).status, "Invalid"));
test("look-alike: O for 0 in a CIN suggests the fix", () => assert.ok(why(one(CIN.replace("019786", "O19786"))).includes(CIN)));
test("look-alike: O for 0 in an LLPIN suggests the fix", () => assert.match(why(one("AAA-12O4")), /AAA-1204/));
test("look-alike: Cyrillic A is rejected", () => assert.strictEqual(one("\u0410AA-1234").status, "Invalid"));
test("look-alike: Cyrillic A is pointed out", () => assert.match(why(one("\u0410AA-1234")), /Cyrillic|\u0410|non-English/i));
test("look-alike: long s is not silently read as S", () => assert.notStrictEqual(one("\u017F\u017F\u017F-1234").status, "Format OK"));
test("look-alike: dotless i is not silently read as I", () => assert.notStrictEqual(one("\u0131\u0131\u0131-1234").status, "Format OK"));

for (const [name, ch] of [["zero-width space", "\u200B"], ["non-breaking space", "\u00A0"], ["byte order mark", "\uFEFF"],
                          ["word joiner", "\u2060"], ["soft hyphen", "\u00AD"], ["left-to-right mark", "\u200E"]])
  test("invisible: " + name + " inside a CIN is ignored", () =>
    assert.strictEqual(one(CIN.slice(0, 6) + ch + CIN.slice(6)).status, "Format OK"));

test("year: current year allowed", () => assert.strictEqual(one(CIN.replace("1973", "2026")).status, "Format OK"));
test("year: next year rejected", () => assert.match(why(one(CIN.replace("1973", "2027"))), /2027/));
test("year: 9999 rejected", () => assert.strictEqual(one(CIN.replace("1973", "9999")).status, "Invalid"));

test("two on a line: space", () => bothOK(CIN + " " + LLP));
test("two on a line: comma", () => bothOK(CIN + ", " + LLP));
test("two on a line: tab", () => bothOK(CIN + "\t" + LLP));
test("two on a line: slash", () => bothOK(CIN + " / " + LLP));
test("two on a line: the word and", () => bothOK(CIN + " and " + LLP));
test("two on a line: LLPIN without hyphen", () => assert.strictEqual(checkAll(CIN + " AAB1234").length, 2));
test("one on a line: company name before the CIN", () => assert.ok(inputs("Reliance Industries " + CIN).includes("Format OK")));
test("one on a line: list number before the CIN", () => assert.deepStrictEqual(inputs("1. " + CIN), ["Format OK"]));

const spaces = " ".repeat(100000);
test("100,000 spaces alone give no results", {timeout: 2000}, () => assert.strictEqual(checkAll(spaces).length, 0));
test("100,000 spaces between two numbers", {timeout: 2000}, () => bothOK(CIN + spaces + LLP));
test("100,000 spaces inside one line finish quickly", () => {
  const t = Date.now(); checkAll("x" + spaces + "y"); assert.ok(Date.now() - t < 1000);
});

test("left-out words are reported", () => assert.match(checkAll("Reliance " + CIN)[0].notes.join(), /not checked: Reliance/));
test("a bad second number is not dropped", () => assert.deepStrictEqual(inputs(CIN + " and AAA-12O4"), ["Format OK", "Invalid"]));
test("spaced CIN after a company name", () => assert.ok(inputs("Acme U72200 DL2015 PTC123456").includes("Format OK")));
test("very long input is not echoed back", () => assert.ok(one("A".repeat(100000)).input.length < 60));

const look = "\u017F\u017F\u017F-1234";
test("glued: CIN then look-alike LLPIN gives two results", () => assert.deepStrictEqual(inputs(CIN + look), ["Check", "Invalid"]));
test("glued: the long s is named", () => assert.match(why(checkAll(CIN + look)[1] || one("x")), /U\+017F/));
test("glued: CIN then LLPIN", () => assert.strictEqual(checkAll(CIN + LLP).length, 2));
test("glued: two CINs", () => assert.strictEqual(checkAll(CIN + CIN).length, 2));
test("glued: two LLPINs", () => assert.strictEqual(checkAll(LLP + "AAB-5678").length, 2));
test("glued: one extra digit is still a length error", () => assert.match(why(checkAll(CIN + "1")[0]), /has 22/));
