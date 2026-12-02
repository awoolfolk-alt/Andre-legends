"use client";

// ─────────────────────────────────────────────────────────────
// QUERY CHEAT SHEET: SQL for SOC analysts
// A study reference built from a community SQL cheat sheet (sources:
// W3Schools and DataQuest), rewritten for entry-level SOC work.
// WHY it is grouped by "how often you'll use it": SOC analysts mostly
// READ logs to investigate. Commands that change data (DROP, DELETE…)
// matter mainly because attackers try to sneak them into web requests.
// It is shown in three places: the Study Menu, SQL Detective and SOC Shift.
// ─────────────────────────────────────────────────────────────

type Row = { clause: string; does: string; soc: string; example: string };

const MUST_KNOW: Row[] = [
  { clause: "SELECT … FROM", does: "Choose the columns and the table to read.", soc: "Pull only the fields you need from a log: who, from where, when.", example: "SELECT username, ip_address FROM log_in_attempts;" },
  { clause: "WHERE", does: "Keep only rows that match a condition.", soc: "Narrow millions of events to the suspicious ones.", example: "SELECT * FROM log_in_attempts WHERE success = 0;" },
  { clause: "AND / OR", does: "AND: every condition must match. OR: any one can match.", soc: "Failed logins AND after hours; this IP OR that IP.", example: "… WHERE success = 0 AND login_time > '18:00';" },
  { clause: "IN", does: "Match any value in a list.", soc: "Check a list of known-bad IPs in one query.", example: "… WHERE ip_address IN ('203.0.113.45', '198.51.100.77');" },
  { clause: "LIKE  %  _", does: "Pattern match. % = any text, _ = one character.", soc: "Hunt for patterns: %powershell%, %.exe, injection strings.", example: "… WHERE path LIKE '%UNION%';" },
  { clause: "BETWEEN", does: "Keep values inside a range (inclusive).", soc: "Look only at the time window around an incident.", example: "… WHERE login_date BETWEEN '2026-03-01' AND '2026-03-05';" },
  { clause: "ORDER BY … DESC", does: "Sort results. DESC = biggest or newest first.", soc: "Put the noisiest users or latest events on top.", example: "… ORDER BY login_date DESC;" },
  { clause: "LIMIT", does: "Return only the first N rows.", soc: "Peek at a sample before running a huge query.", example: "SELECT * FROM log_in_attempts LIMIT 10;" },
  { clause: "COUNT + GROUP BY", does: "GROUP BY makes one bucket per value; COUNT counts each bucket.", soc: "The #1 SOC pattern: failed logins per user, requests per IP.", example: "SELECT username, COUNT(*) FROM log_in_attempts WHERE success = 0 GROUP BY username;" },
  { clause: "HAVING", does: "Filter groups after they are counted (WHERE can't see counts).", soc: "Keep only users over an alert threshold, like 10 failures.", example: "… GROUP BY username HAVING COUNT(*) >= 10;" },
  { clause: "AS", does: "Rename a column or table in the output.", soc: "Readable results you can paste into a ticket.", example: "SELECT COUNT(*) AS failures FROM log_in_attempts;" },
];

const GOOD_TO_KNOW: Row[] = [
  { clause: "JOIN", does: "Combine rows from two tables where a column matches.", soc: "Attach the owner and department to a device in an alert.", example: "… FROM employees JOIN machines ON employees.device_id = machines.device_id;" },
  { clause: "LEFT JOIN", does: "Keep every row from the left table, even with no match.", soc: "Find assets nobody owns; they're often unpatched.", example: "… FROM machines LEFT JOIN employees ON machines.device_id = employees.device_id;" },
  { clause: "IS NULL", does: "Find empty values. (= NULL never works.)", soc: "Spot gaps: no owner, no logout, missing field.", example: "… WHERE employees.username IS NULL;" },
  { clause: "DISTINCT", does: "Remove duplicates; COUNT(DISTINCT x) counts unique values.", soc: "How many different accounts did one IP try? (password spraying)", example: "SELECT ip_address, COUNT(DISTINCT username) FROM log_in_attempts GROUP BY ip_address;" },
  { clause: "MIN / MAX", does: "Smallest and largest value.", soc: "First seen and last seen for an IP or user.", example: "SELECT MIN(login_date), MAX(login_date) FROM log_in_attempts WHERE ip_address = '203.0.113.45';" },
  { clause: "CASE", does: "Return a value based on conditions, like if/else.", soc: "Label results with a risk level for your report.", example: "SELECT username, CASE WHEN success = 0 THEN 'Review' ELSE 'OK' END AS status FROM log_in_attempts;" },
];

const ATTACKS = [
  { pattern: "' OR 1=1 --", meaning: "Makes a login check always true and comments out the password check.", sign: "A quote ( ' ) followed by OR 1=1 in a username or URL." },
  { pattern: "' UNION SELECT …", meaning: "Glues a second query onto the real one to steal data from another table.", sign: "UNION SELECT inside a search box or URL parameter." },
  { pattern: "'; DROP TABLE …", meaning: "Tries to run a destructive command after the real query.", sign: "DROP, DELETE or ; inside user input." },
];

const SIEM = [
  { task: "Filter to failed logins", sql: "WHERE success = 0", spl: "success=0", kql: "| where success == 0" },
  { task: "Pick columns", sql: "SELECT username, ip_address", spl: "| table username ip_address", kql: "| project username, ip_address" },
  { task: "Count per user", sql: "COUNT(*) … GROUP BY username", spl: "| stats count by username", kql: "| summarize count() by username" },
  { task: "Only over a threshold", sql: "HAVING COUNT(*) >= 10", spl: "| where count >= 10", kql: "| where count_ >= 10" },
  { task: "Unique accounts per IP", sql: "COUNT(DISTINCT username) … GROUP BY ip_address", spl: "| stats dc(username) by ip_address", kql: "| summarize dcount(username) by ip_address" },
  { task: "Top 10, biggest first", sql: "ORDER BY failures DESC LIMIT 10", spl: "| sort - count | head 10", kql: "| sort by count_ desc | take 10" },
  { task: "First / last seen", sql: "MIN(login_date), MAX(login_date)", spl: "| stats min(_time) max(_time) by ip", kql: "| summarize min(TimeGenerated), max(TimeGenerated) by ip" },
];

const ORDER = [
  ["FROM", "Pick the table (and any JOINs)."],
  ["WHERE", "Throw away rows that don't match."],
  ["GROUP BY", "Put the remaining rows into buckets."],
  ["HAVING", "Throw away buckets that don't match."],
  ["SELECT", "Choose the columns and do COUNT, MIN, MAX…"],
  ["ORDER BY", "Sort what's left."],
  ["LIMIT", "Keep the first N rows."],
];

function Table({ rows }: { rows: Row[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left text-xs">
        <thead><tr>{["Clause", "What it does", "Why a SOC analyst uses it", "Example on the training data"].map((h) => <th key={h} scope="col" className="border-b border-[#405148] px-2 py-2 font-mono text-[#e7d8ac]">{h}</th>)}</tr></thead>
        <tbody>{rows.map((row) => (
          <tr key={row.clause} className="align-top">
            <th scope="row" className="border-b border-[#27352c] px-2 py-2 font-mono text-[#c7f1cf]">{row.clause}</th>
            <td className="border-b border-[#27352c] px-2 py-2 text-[#dbe1d4]">{row.does}</td>
            <td className="border-b border-[#27352c] px-2 py-2 text-[#dbe1d4]">{row.soc}</td>
            <td className="border-b border-[#27352c] px-2 py-2"><code className="break-words font-mono text-[11px] text-[#9bc5a8]">{row.example}</code></td>
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}

export default function QueryCheatSheet({ start = "sql" }: { start?: "sql" | "siem" }) {
  const siem = (
    <section key="siem" className="rounded border border-[#405148] bg-[#101815] p-3">
      <h3 className="font-mono text-xs font-bold text-[#e7d8ac]">SAME QUESTION, THREE TOOLS · SQL ↔ SPLUNK SPL ↔ MICROSOFT KQL</h3>
      <p className="mt-1 text-xs leading-5 text-[#c5cebf]">SIEMs like Splunk and Microsoft Sentinel use their own query languages, but the ideas are the same. Learn the SQL idea once, then match the words.</p>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead><tr>{["Task", "SQL", "Splunk (SPL)", "Sentinel (KQL)"].map((h) => <th key={h} scope="col" className="border-b border-[#405148] px-2 py-2 font-mono text-[#e7d8ac]">{h}</th>)}</tr></thead>
          <tbody>{SIEM.map((row) => (
            <tr key={row.task} className="align-top">
              <th scope="row" className="border-b border-[#27352c] px-2 py-2 text-[#dbe1d4]">{row.task}</th>
              {[row.sql, row.spl, row.kql].map((code, i) => <td key={i} className="border-b border-[#27352c] px-2 py-2"><code className="font-mono text-[11px] text-[#9bc5a8]">{code}</code></td>)}
            </tr>
          ))}</tbody>
        </table>
      </div>
    </section>
  );

  const sqlSections = [
    <section key="order" className="rounded border border-[#405148] bg-[#101815] p-3">
      <h3 className="font-mono text-xs font-bold text-[#e7d8ac]">HOW THE DATABASE READS YOUR QUERY (ORDER OF EXECUTION)</h3>
      <p className="mt-1 text-xs leading-5 text-[#c5cebf]">You <i>write</i> SELECT first, but the database <i>runs</i> it in this order. That's why WHERE can't use COUNT (counting hasn't happened yet) and HAVING can.</p>
      <ol className="mt-2 grid gap-1 sm:grid-cols-2">{ORDER.map(([step, text], i) => <li key={step} className="text-xs text-[#dbe1d4]"><span className="font-mono text-[#c7f1cf]">{i + 1}. {step}</span> · {text}</li>)}</ol>
    </section>,
    <section key="must" className="rounded border border-[#526a59] bg-[#101815] p-3">
      <h3 className="font-mono text-xs font-bold text-[#e7d8ac]">MUST KNOW · DAILY INVESTIGATING</h3>
      <Table rows={MUST_KNOW} />
    </section>,
    <section key="good" className="rounded border border-[#405148] bg-[#101815] p-3">
      <h3 className="font-mono text-xs font-bold text-[#e7d8ac]">GOOD TO KNOW · DEEPER INVESTIGATIONS</h3>
      <Table rows={GOOD_TO_KNOW} />
    </section>,
    <section key="attacks" className="rounded border border-[#665d3e] bg-[#28271e] p-3">
      <h3 className="font-mono text-xs font-bold text-[#f2e5b9]">RECOGNIZE IN ATTACKS · SQL INJECTION</h3>
      <p className="mt-1 text-xs leading-5 text-[#e4dfce]">As an analyst you'll usually have <b>read-only</b> access, so you rarely run CREATE, ALTER, DROP, INSERT, UPDATE or DELETE. You still need to recognize them, because attackers type SQL into login boxes and URLs. The fix developers use is <b>parameterized queries</b>: user input is treated as data, never as code.</p>
      <ul className="mt-2 space-y-2">{ATTACKS.map((a) => <li key={a.pattern} className="text-xs text-[#e4dfce]"><code className="font-mono text-[#f6d68a]">{a.pattern}</code> · {a.meaning} <span className="text-[#aeb7a7]">Look for: {a.sign}</span></li>)}</ul>
    </section>,
  ];

  return (
    <div className="space-y-3">
      <header>
        <p className="font-mono text-[10px] tracking-[0.2em] text-[#9bc5a8]">QUERY CHEAT SHEET · SQL FOR SOC ANALYSTS</p>
        <p className="mt-1 text-xs leading-5 text-[#c5cebf]">Every example runs on the SQL Detective training tables. Rewritten for SOC work from a community SQL cheat sheet (sources: W3Schools, DataQuest).</p>
      </header>
      {start === "siem" ? [siem, ...sqlSections] : [...sqlSections, siem]}
    </div>
  );
}
