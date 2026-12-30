// Page only: read the box, call checkAll, list the results.
const $ = id => document.getElementById(id);

function line(parent, tag, text) {
  const e = document.createElement(tag);
  e.textContent = text; // textContent so pasted text never runs as HTML
  parent.append(e);
  return e;
}

// status from checker.js -> [css class, label]
const VIEW = {"Format OK": ["ok", "Valid format"], Check: ["check", "Valid format, please review"], Invalid: ["invalid", "Invalid"]};

function showCounts(results) {
  const box = $("summary");
  box.textContent = "";
  if (!results.length) { box.textContent = "Paste at least one CIN or LLPIN."; return; }
  const count = status => results.filter(r => r.status === status).length;
  line(box, "span", results.length + " checked").className = "total";
  line(box, "span", count("Format OK") + " valid").className = "ok";
  line(box, "span", count("Invalid") + " invalid").className = "invalid";
  line(box, "span", count("Check") + " need review").className = "check"; // shown even when 0
}

$("check").addEventListener("click", () => {
  const results = checkAll($("input").value);
  $("results").textContent = "";
  showCounts(results);
  for (const r of results) {
    const [cls, label] = VIEW[r.status];
    const item = line($("results"), "li", "");
    item.className = cls;
    line(item, "strong", label);
    line(item, "code", r.input);
    if (r.status !== "Invalid") {
      const table = line(item, "dl", "");
      const d = r.details;
      [["Entity", r.kind], ["Listing", d.Listed], ["State", d.State], ["Incorporated", d.Year], ["Type", d.Type]].forEach(([k, v]) => {
        const pair = line(table, "div", "");
        line(pair, "dt", k);
        line(pair, "dd", v);
      });
    }
    const messages = [...r.errors, ...r.warnings, ...r.notes];
    if (messages.length) {
      const list = line(item, "ul", "");
      messages.forEach(m => line(list, "li", m));
    }
  }
});
