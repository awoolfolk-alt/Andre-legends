"use client";

import { useEffect, useRef, useState } from "react";
import type { Database } from "sql.js";
import QueryCheatSheet from "@/components/QueryCheatSheet";
import {
  createSqlTrainingDatabase,
  executeReadOnlySql,
  runParameterizedLogin,
  type SqlQueryResult,
} from "@/game/data/content/sql";

// ─────────────────────────────────────────────────────────────
// SQL DETECTIVE
// Every case TEACHES before it tests:
//   skill   = the SQL idea this case practices
//   why     = why a SOC analyst does this on the job
//   learn   = short plain-language explanation
//   syntax  = the pattern to follow
//   steps   = what to do, one step at a time
//   starter = a half-built query to finish (not the answer)
//   answer  = revealed only if the player asks
//   found   = what the result means once the case is solved
// ─────────────────────────────────────────────────────────────

type Case = {
  title: string;
  skill: string;
  why: string;
  learn: string[];
  syntax: string;
  steps: string[];
  starter: string;
  hint: string;
  answer: string;
  found: string;
  injection?: boolean;
  check: (sql: string, result: SqlQueryResult) => boolean;
};

const has = (result: SqlQueryResult, value: string) => result.rows.some((row) => row.some((cell) => String(cell) === value));

const CASES: Case[] = [
  {
    title: "Schema Card",
    skill: "Reading a table's columns",
    why: "Before you search any log, you need to know what fields it has. Every SIEM investigation starts by learning the data.",
    learn: ["A table is like a spreadsheet: columns are the fields, rows are the events.", "SQLite can list a table's columns with pragma_table_info('table_name')."],
    syntax: "SELECT name FROM pragma_table_info('table_name');",
    steps: ["Replace table_name with log_in_attempts.", "Run the query and read the column names it returns."],
    starter: "SELECT name FROM pragma_table_info('table_name');",
    hint: "The table you want is log_in_attempts.",
    answer: "SELECT name FROM pragma_table_info('log_in_attempts');",
    found: "These are your evidence fields: who (username), when (login_date, login_time), where (country, ip_address) and the outcome (success).",
    check: (sql, result) => /pragma_table_info\(\s*['"]log_in_attempts['"]|select\s+\*\s+from\s+log_in_attempts/i.test(sql) && result.rows.length > 0,
  },
  {
    title: "First Query",
    skill: "SELECT … FROM",
    why: "Pulling raw events is the first step of every investigation.",
    learn: ["SELECT says which columns you want. * means all of them.", "FROM says which table to read."],
    syntax: "SELECT columns FROM table;",
    steps: ["Choose * (all columns).", "Read from log_in_attempts.", "Run it and scroll the evidence."],
    starter: "SELECT ___ FROM ___;",
    hint: "Fill in * and log_in_attempts.",
    answer: "SELECT * FROM log_in_attempts;",
    found: "That's every login event. Next you'll learn to narrow it down, because real logs have millions of rows.",
    check: (sql, result) => /select\s+.+\s+from\s+log_in_attempts/i.test(sql) && result.rows.length > 0,
  },
  {
    title: "Find Failed Logins",
    skill: "WHERE",
    why: "Failed logins are the first sign of password guessing.",
    learn: ["WHERE keeps only the rows that match a condition.", "In this table, success is stored as a number: 1 = worked, 0 = failed."],
    syntax: "SELECT columns FROM table WHERE column = value;",
    steps: ["Select username and event_id.", "Read from log_in_attempts.", "Keep only rows where success = 0."],
    starter: "SELECT username, event_id FROM log_in_attempts WHERE ___;",
    hint: "The condition is success = 0.",
    answer: "SELECT username, event_id FROM log_in_attempts WHERE success = 0;",
    found: "Each row is a failed attempt. A few are normal (typos). Many for one user is not; you'll count them in Case 10.",
    check: (sql, result) => /where[\s\S]*success\s*=\s*(0|false)/i.test(sql) && result.rows.length > 0,
  },
  {
    title: "After Hours",
    skill: "AND (two conditions)",
    why: "A failed login at 2 PM is a typo. A failed login at 10 PM is worth a second look.",
    learn: ["AND means both conditions must be true.", "Times are stored as text like '18:00', so login_time > '18:00' means after 6 PM."],
    syntax: "… WHERE condition1 AND condition2;",
    steps: ["Keep login_time after '18:00'.", "AND keep only success = 0."],
    starter: "SELECT username, login_time FROM log_in_attempts WHERE login_time > '18:00' AND ___;",
    hint: "Add success = 0 after AND.",
    answer: "SELECT username, login_time FROM log_in_attempts WHERE login_time > '18:00' AND success = 0;",
    found: "These are failed attempts outside business hours, a common item on a SOC triage checklist.",
    check: (sql, result) => /login_time\s*>\s*['"]18:00['"]/i.test(sql) && /and[\s\S]*success\s*=\s*(0|false)/i.test(sql) && result.rows.length > 0,
  },
  {
    title: "Date Range",
    skill: "BETWEEN",
    why: "Investigations focus on the time window around an incident.",
    learn: ["BETWEEN a AND b keeps values from a to b, including both ends.", "Dates are stored as 'YYYY-MM-DD' text, which sorts correctly."],
    syntax: "… WHERE column BETWEEN 'start' AND 'end';",
    steps: ["Use login_date.", "Start at '2026-03-01' and end at '2026-03-05'."],
    starter: "SELECT username, login_date FROM log_in_attempts WHERE login_date BETWEEN ___ AND ___;",
    hint: "'2026-03-01' and '2026-03-05' (keep the quotes).",
    answer: "SELECT username, login_date FROM log_in_attempts WHERE login_date BETWEEN '2026-03-01' AND '2026-03-05';",
    found: "You've scoped the evidence to the first five days of March.",
    check: (sql, result) => /login_date[\s\S]*between[\s\S]*and/i.test(sql) && result.rows.length > 0,
  },
  {
    title: "Off-Country Sweep",
    skill: "LIKE and NOT LIKE",
    why: "Logins from unexpected countries can mean a stolen password.",
    learn: ["LIKE matches a pattern. % stands for any text.", "'MEX%' matches anything starting with MEX (both MEX and MEXICO).", "NOT LIKE flips it."],
    syntax: "… WHERE column NOT LIKE 'pattern%';",
    steps: ["Use the country column.", "Exclude anything that starts with MEX."],
    starter: "SELECT username, country FROM log_in_attempts WHERE country ___ 'MEX%';",
    hint: "Put NOT LIKE in the blank.",
    answer: "SELECT username, country FROM log_in_attempts WHERE country NOT LIKE 'MEX%';",
    found: "Messy data (MEX vs. MEXICO) is normal in real logs. Patterns catch both spellings.",
    check: (sql, result) => /country\s+not\s+like\s+['"]MEX%['"]/i.test(sql) && result.rows.length > 0,
  },
  {
    title: "Department Sweep",
    skill: "= plus LIKE",
    why: "When a phishing email hits one department, you scope who might be affected.",
    learn: ["Use = for an exact match and LIKE for a pattern.", "'East%' matches East-1, East-2 and so on."],
    syntax: "… WHERE column = 'value' AND column LIKE 'pattern%';",
    steps: ["Read from employees.", "department = 'Marketing'.", "AND office LIKE 'East%'."],
    starter: "SELECT username, office FROM employees WHERE department = ___ AND office LIKE ___;",
    hint: "'Marketing' and 'East%'.",
    answer: "SELECT username, office FROM employees WHERE department = 'Marketing' AND office LIKE 'East%';",
    found: "That's your list of people to check if the East-side Marketing team was targeted.",
    check: (sql, result) => /department\s*=\s*['"]Marketing['"]/i.test(sql) && /office\s+like\s+['"]East%['"]/i.test(sql) && result.rows.length > 0,
  },
  {
    title: "Join the Dots",
    skill: "JOIN",
    why: "Alerts show a device ID. A JOIN tells you who owns it and what it runs.",
    learn: ["JOIN combines two tables where a shared column matches.", "ON says which columns must match: here, device_id in both tables.", "table.column says which table a column comes from."],
    syntax: "SELECT a.col, b.col FROM a JOIN b ON a.key = b.key;",
    steps: ["Start FROM employees.", "JOIN machines.", "Match ON employees.device_id = machines.device_id."],
    starter: "SELECT employees.username, machines.operating_system FROM employees JOIN machines ON ___;",
    hint: "employees.device_id = machines.device_id",
    answer: "SELECT employees.username, machines.operating_system FROM employees JOIN machines ON employees.device_id = machines.device_id;",
    found: "Every employee is now paired with their machine, which is what you'd add to an alert ticket.",
    check: (sql, result) => /join\s+machines/i.test(sql) && /device_id\s*=\s*.*device_id/i.test(sql) && result.rows.length > 0,
  },
  {
    title: "Syntax Sniper",
    skill: "Clause order",
    why: "Real queries break when clauses are out of order. Spotting it fast saves time on shift.",
    learn: ["SQL must be written in this order: SELECT, FROM, WHERE, GROUP BY, HAVING, ORDER BY, LIMIT.", "This starter query has FROM in the wrong place."],
    syntax: "SELECT … FROM … WHERE … ORDER BY …;",
    steps: ["Run the starter and read the error.", "Move FROM log_in_attempts so it comes right after the columns.", "Run it again."],
    starter: "SELECT username, event_id WHERE success = 0 FROM log_in_attempts ORDER BY event_id;",
    hint: "FROM goes before WHERE.",
    answer: "SELECT username, event_id FROM log_in_attempts WHERE success = 0 ORDER BY event_id;",
    found: "Fixed. When a query errors, check clause order first.",
    check: (sql, result) => {
      const select = sql.search(/\bselect\b/i);
      const from = sql.search(/\bfrom\b/i);
      const where = sql.search(/\bwhere\b/i);
      return select >= 0 && from > select && where > from && /log_in_attempts/i.test(sql) && result.rows.length > 0;
    },
  },
  {
    title: "Count the Noise",
    skill: "COUNT + GROUP BY",
    why: "Analysts don't read failures one by one. They count them per user to see who stands out. This is the most-used pattern in SOC work.",
    learn: ["GROUP BY username puts every row for the same user in one bucket.", "COUNT(*) counts the rows in each bucket.", "AS failures names the count column. ORDER BY failures DESC puts the biggest on top."],
    syntax: "SELECT col, COUNT(*) AS n FROM table WHERE … GROUP BY col ORDER BY n DESC;",
    steps: ["Keep only failed logins (success = 0).", "Group them by username.", "Count each group and sort biggest first."],
    starter: "SELECT username, COUNT(*) AS failures\nFROM log_in_attempts\nWHERE success = 0\nGROUP BY ___\nORDER BY failures DESC;",
    hint: "Group by the same column you selected: username.",
    answer: "SELECT username, COUNT(*) AS failures FROM log_in_attempts WHERE success = 0 GROUP BY username ORDER BY failures DESC;",
    found: "One account has far more failures than the rest. That outlier is your lead.",
    check: (sql, result) => /count\s*\(/i.test(sql) && /group\s+by\s+(\w+\.)?username/i.test(sql) && /success\s*=\s*(0|false)/i.test(sql) && result.rows.length > 0,
  },
  {
    title: "Brute-Force Threshold",
    skill: "HAVING",
    why: "SIEM alert rules work like this: fire when one account has 10+ failures. You're writing the logic behind that alert.",
    learn: ["WHERE filters rows before they're grouped, so it can't see counts.", "HAVING filters groups after they're counted.", "HAVING COUNT(*) >= 10 keeps only users with 10 or more failures."],
    syntax: "… GROUP BY col HAVING COUNT(*) >= number;",
    steps: ["Start from your Case 10 query.", "Add a HAVING line after GROUP BY.", "Keep only users with 10 or more failures."],
    starter: "SELECT username, ip_address, COUNT(*) AS failures\nFROM log_in_attempts\nWHERE success = 0\nGROUP BY username, ip_address\n___;",
    hint: "HAVING COUNT(*) >= 10",
    answer: "SELECT username, ip_address, COUNT(*) AS failures FROM log_in_attempts WHERE success = 0 GROUP BY username, ip_address HAVING COUNT(*) >= 10;",
    found: "bmoreno was hit 12 times from 203.0.113.45 in a few minutes. Check event 49: the next login from that IP succeeded. That's a likely account takeover, so you'd escalate.",
    check: (sql, result) => /having\s+count/i.test(sql) && has(result, "bmoreno"),
  },
  {
    title: "Password Spray",
    skill: "COUNT(DISTINCT …)",
    why: "Brute force hits one account many times. Password spraying flips it: one IP tries one password on many accounts, so no single account looks noisy.",
    learn: ["COUNT(DISTINCT username) counts how many different users appear, ignoring repeats.", "Group by ip_address to get one row per attacker IP.", "Use HAVING to keep IPs that tried 5 or more accounts."],
    syntax: "SELECT ip, COUNT(DISTINCT user) AS accounts … GROUP BY ip HAVING COUNT(DISTINCT user) >= 5;",
    steps: ["Keep failed logins only.", "Group by ip_address.", "Count distinct usernames and keep IPs with 5 or more."],
    starter: "SELECT ip_address, COUNT(DISTINCT ___) AS accounts\nFROM log_in_attempts\nWHERE success = 0\nGROUP BY ip_address\nHAVING COUNT(DISTINCT username) >= 5;",
    hint: "The blank is username.",
    answer: "SELECT ip_address, COUNT(DISTINCT username) AS accounts FROM log_in_attempts WHERE success = 0 GROUP BY ip_address HAVING COUNT(DISTINCT username) >= 5;",
    found: "198.51.100.77 tried six different accounts, once each, within minutes. That's a password spray. You'd block the IP and check whether any of those accounts later logged in.",
    check: (sql, result) => /count\s*\(\s*distinct\s+(\w+\.)?username/i.test(sql) && /group\s+by\s+(\w+\.)?ip_address/i.test(sql) && has(result, "198.51.100.77"),
  },
  {
    title: "Ghost Device",
    skill: "LEFT JOIN + IS NULL",
    why: "Devices nobody owns don't get patched or watched. Attackers love them.",
    learn: ["A normal JOIN drops rows with no match.", "LEFT JOIN keeps every row from the left table; missing matches show up as NULL.", "IS NULL finds those empty matches. (= NULL never works in SQL.)"],
    syntax: "SELECT … FROM left LEFT JOIN right ON … WHERE right.col IS NULL;",
    steps: ["Start FROM machines (the table you want to keep in full).", "LEFT JOIN employees on device_id.", "Keep rows where employees.username IS NULL."],
    starter: "SELECT machines.device_id, machines.operating_system, machines.os_patch_date\nFROM machines\nLEFT JOIN employees ON machines.device_id = employees.device_id\nWHERE ___;",
    hint: "employees.username IS NULL",
    answer: "SELECT machines.device_id, machines.operating_system, machines.os_patch_date FROM machines LEFT JOIN employees ON machines.device_id = employees.device_id WHERE employees.username IS NULL;",
    found: "D-199 runs Windows 10, hasn't been patched since 2025-06-30, and has no owner. You'd report it to IT asset management.",
    check: (sql, result) => /left\s+join/i.test(sql) && /is\s+null/i.test(sql) && has(result, "D-199"),
  },
  {
    title: "Injection in the Logs",
    skill: "LIKE to hunt attack patterns",
    why: "Attackers type SQL into URLs and login boxes. Analysts search web logs for those patterns.",
    learn: ["' OR 1=1 tries to make a login check always true.", "UNION SELECT tries to glue on a second query to steal data.", "DROP tries to delete a table.", "Use LIKE '%text%' to find a pattern anywhere, and OR to search for several at once."],
    syntax: "… WHERE path LIKE '%a%' OR path LIKE '%b%' OR path LIKE '%c%';",
    steps: ["Read from web_logs.", "Search path for 1=1, UNION and DROP.", "Look at which IP sent them and the status code."],
    starter: "SELECT request_id, ip_address, path, status\nFROM web_logs\nWHERE path LIKE '%1=1%' OR ___;",
    hint: "Add path LIKE '%UNION%' OR path LIKE '%DROP%'.",
    answer: "SELECT request_id, ip_address, path, status FROM web_logs WHERE path LIKE '%1=1%' OR path LIKE '%UNION%' OR path LIKE '%DROP%';",
    found: "All three attacks came from 203.0.113.9 within 16 minutes. Status 500 means the server errored, so you'd escalate to check whether any of them worked.",
    check: (sql, result) => /from\s+web_logs/i.test(sql) && /like/i.test(sql) && result.rows.length === 3 && has(result, "203.0.113.9"),
  },
  {
    title: "Injection Lab",
    skill: "Why parameterized queries stop injection",
    why: "You just found injection attempts. This shows the developer-side fix you'd recommend in your report.",
    learn: ["A vulnerable app pastes your text straight into SQL code, so ' OR 1=1 -- changes the query.", "A safe app uses a parameterized (prepared) query: your text fills a ? slot and stays data.", "This simulator only runs the safe version."],
    syntax: "SELECT username FROM lab_users WHERE username = ? AND password = ?",
    steps: ["Leave ' OR 1=1 -- in the username box.", "Run the prepared-statement check.", "Zero rows means the attack failed."],
    starter: "",
    hint: "Just click Run prepared-statement check.",
    answer: "",
    found: "No rows came back: the attack string was treated as a strange username, not as code.",
    injection: true,
    check: (_sql, result) => result.rows.length === 0 && !result.error,
  },
];

export default function SQLDetective() {
  const [level, setLevel] = useState(0);
  const [database, setDatabase] = useState<Database | null>(null);
  const [query, setQuery] = useState(CASES[0].starter);
  const [result, setResult] = useState<SqlQueryResult | null>(null);
  const [complete, setComplete] = useState(false);
  const [solved, setSolved] = useState<Set<number>>(new Set());
  const [hint, setHint] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [username, setUsername] = useState("' OR 1=1 --");
  const [password, setPassword] = useState("not-a-real-password");
  const [injectionResult, setInjectionResult] = useState<SqlQueryResult | null>(null);
  const [loadingError, setLoadingError] = useState("");
  const databaseRef = useRef<Database | null>(null);
  const currentCase = CASES[level];

  useEffect(() => {
    let disposed = false;
    createSqlTrainingDatabase()
      .then((nextDatabase) => {
        if (disposed) {
          nextDatabase.close();
          return;
        }
        databaseRef.current = nextDatabase;
        setDatabase(nextDatabase);
      })
      .catch((error: unknown) => {
        console.error("Could not initialize the SQL Detective sandbox.", error);
        setLoadingError(error instanceof Error ? error.message : "The SQL sandbox could not start.");
      });
    return () => {
      disposed = true;
      databaseRef.current?.close();
      databaseRef.current = null;
    };
  }, []);

  function finish(ok: boolean) {
    setComplete(ok);
    if (ok) setSolved((previous) => new Set(previous).add(level));
  }

  function runQuery(event: React.FormEvent) {
    event.preventDefault();
    const activeDatabase = databaseRef.current;
    if (!activeDatabase || currentCase.injection) return;
    const response = executeReadOnlySql(activeDatabase, query);
    setResult(response);
    finish(currentCase.check(query, response));
  }

  function runInjectionDemo() {
    const activeDatabase = databaseRef.current;
    if (!activeDatabase) return;
    const response = runParameterizedLogin(activeDatabase, username, password);
    setInjectionResult(response);
    setResult(response);
    finish(currentCase.check("", response));
  }

  function selectCase(nextLevel: number) {
    setLevel(nextLevel);
    setQuery(CASES[nextLevel].starter);
    setResult(null);
    setInjectionResult(null);
    setComplete(false);
    setHint(false);
  }

  return (
    <section className="space-y-4 rounded border border-[#526a59] bg-[#19251f] p-4 sm:p-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] tracking-[0.2em] text-[#9bc5a8]">SQL DETECTIVE · CASE {level + 1} OF {CASES.length} · {solved.size} SOLVED</p>
          <h2 className="mt-2 text-xl font-bold text-[#f2e5b9]">{currentCase.title}</h2>
        </div>
        <button type="button" onClick={() => setSheet((open) => !open)} aria-expanded={sheet} className="min-h-10 rounded border border-[#665d3e] px-3 font-mono text-xs">{sheet ? "Close cheat sheet" : "📖 Open cheat sheet"}</button>
      </header>

      {sheet && <div className="rounded border border-[#665d3e] bg-[#141c18] p-3"><QueryCheatSheet /></div>}

      <div className="flex flex-wrap gap-2" aria-label="SQL Detective cases">
        {CASES.map((item, index) => <button key={item.title} type="button" onClick={() => selectCase(index)} aria-pressed={level === index} title={item.title} className={`min-h-10 rounded border px-3 text-xs ${level === index ? "border-[#c6d9a5] bg-[#344c3b]" : "border-[#405148]"}`}>{solved.has(index) ? "✓ " : ""}Case {index + 1}</button>)}
      </div>

      {/* LEARN FIRST: the idea, why it matters, the pattern and the steps. */}
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="rounded border border-[#405148] bg-[#101815] p-3">
          <p className="font-mono text-[10px] tracking-[0.15em] text-[#9bc5a8]">WHAT YOU&apos;RE LEARNING · {currentCase.skill.toUpperCase()}</p>
          <p className="mt-2 text-sm leading-6 text-[#f2e5b9]"><b>Why analysts do this:</b> {currentCase.why}</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6 text-[#dbe1d4]">{currentCase.learn.map((line) => <li key={line}>{line}</li>)}</ul>
          <p className="mt-2 font-mono text-[10px] text-[#9bc5a8]">PATTERN</p>
          <code className="mt-1 block whitespace-pre-wrap rounded bg-[#0b100e] p-2 font-mono text-xs text-[#c7f1cf]">{currentCase.syntax}</code>
        </div>
        <div className="rounded border border-[#405148] bg-[#101815] p-3">
          <p className="font-mono text-[10px] tracking-[0.15em] text-[#9bc5a8]">YOUR STEPS</p>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm leading-6 text-[#dbe1d4]">{currentCase.steps.map((step) => <li key={step}>{step}</li>)}</ol>
          {!currentCase.injection && <p className="mt-3 text-xs leading-5 text-[#aeb7a7]">The query box starts half-built. Fill in the ___ blanks, then run it.</p>}
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-4">
        {[
          ["log_in_attempts", "event_id · username · login_date · login_time · country · ip_address · success (1 = worked, 0 = failed)"],
          ["employees", "employee_id · device_id · username · department · office"],
          ["machines", "device_id · operating_system · email_client · os_patch_date"],
          ["web_logs", "request_id · ip_address · request_time · method · path · status"],
        ].map(([table, columns]) => <div key={table} className="rounded border border-[#405148] bg-[#101815] p-3">
          <p className="font-mono text-xs font-bold text-[#e7d8ac]">{table}</p>
          <p className="mt-2 text-xs leading-5 text-[#c5cebf]">{columns}</p>
        </div>)}
      </div>

      {!currentCase.injection ? (
        <form onSubmit={runQuery} className="space-y-3">
          <label htmlFor="sql-query" className="block font-mono text-xs text-[#9bc5a8]">SQL QUERY · SELECT ONLY</label>
          <textarea id="sql-query" value={query} onChange={(event) => setQuery(event.target.value)} rows={5} spellCheck={false} className="min-h-32 w-full rounded border border-[#526a59] bg-[#0b100e] p-3 font-mono text-sm text-[#c7f1cf]" />
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" disabled={!database} className="min-h-11 rounded bg-[#344c3b] px-4 font-mono text-xs disabled:opacity-40">Run query</button>
            <button type="button" onClick={() => setHint(true)} className="min-h-11 rounded border border-[#665d3e] px-3 text-xs">Show a hint</button>
            <button type="button" onClick={() => { setQuery(currentCase.answer); setHint(true); }} className="min-h-11 rounded border border-[#405148] px-3 text-xs">Show the answer</button>
            {hint && <p className="text-sm text-[#e7d8ac]">Hint: {currentCase.hint}</p>}
          </div>
        </form>
      ) : (
        <div className="space-y-3 rounded border border-[#665d3e] bg-[#28271e] p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs">Fake username<input value={username} onChange={(event) => setUsername(event.target.value)} className="mt-1 min-h-11 w-full rounded border border-[#526a59] bg-[#101815] px-3 font-mono text-sm text-white" /></label>
            <label className="text-xs">Fake password<input value={password} onChange={(event) => setPassword(event.target.value)} className="mt-1 min-h-11 w-full rounded border border-[#526a59] bg-[#101815] px-3 font-mono text-sm text-white" /></label>
          </div>
          <button type="button" onClick={runInjectionDemo} disabled={!database} className="min-h-11 rounded bg-[#344c3b] px-4 font-mono text-xs disabled:opacity-40">Run prepared-statement check</button>
          {injectionResult && <p className="text-xs text-[#c5cebf]">Bound query: <code>SELECT username FROM lab_users WHERE username = ? AND password = ?</code> · Input is data, not SQL code.</p>}
        </div>
      )}

      {loadingError && <p role="alert" className="text-sm text-amber-200">Could not start the SQL simulator: {loadingError}</p>}
      {result && (
        <div className="overflow-x-auto rounded border border-[#405148] bg-[#101815]">
          {result.error ? <p role="alert" className="p-3 text-sm text-amber-200">{result.error}{result.error.startsWith("SQL error") ? " · Check spelling, quotes, and that every ___ blank is filled in." : ""}</p> : (
            <table className="w-full border-collapse text-left text-xs">
              <caption className="p-2 text-left text-[#9bc5a8]">Query output · {result.rows.length} rows</caption>
              <thead><tr>{result.columns.map((column) => <th key={column} scope="col" className="border-b border-[#405148] px-3 py-2 font-mono text-[#e7d8ac]">{column}</th>)}</tr></thead>
              <tbody>{result.rows.slice(0, 100).map((row, rowIndex) => <tr key={rowIndex}>{row.map((value, columnIndex) => <td key={columnIndex} className="border-b border-[#27352c] px-3 py-2 text-[#dbe1d4]">{String(value ?? "NULL")}</td>)}</tr>)}</tbody>
            </table>
          )}
          {result.rows.length > 100 && <p className="p-2 text-xs text-[#aeb7a7]">Showing the first 100 rows.</p>}
        </div>
      )}
      {result && (complete ? (
        <div className="rounded border border-[#8ac7a6] bg-[#173b38] p-3" aria-live="polite">
          <p className="font-mono text-xs text-[#a9e3be]">CASE SOLVED · WHAT YOU FOUND</p>
          <p className="mt-1 text-sm leading-6 text-[#e7f5ea]">{currentCase.found}</p>
          {level < CASES.length - 1 && <button type="button" onClick={() => selectCase(level + 1)} className="mt-2 min-h-10 rounded bg-[#344c3b] px-3 font-mono text-xs">Next case →</button>}
        </div>
      ) : (
        <p className="font-mono text-xs text-[#e7d8ac]" aria-live="polite">NOT SOLVED YET · Re-read the steps, compare your query to the pattern, or open the hint.</p>
      ))}
      <p className="text-xs text-[#aeb7a7]">All records are invented and generated when the lab starts. The database exists only in this page; writes are disabled and no network request is made.</p>
    </section>
  );
}
