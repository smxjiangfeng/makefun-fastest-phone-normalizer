import { readFileSync, writeFileSync, readdirSync, mkdirSync } from "node:fs";

const CODES = new Map<string, [number, number[]]>([
  ["1", [0, [10]]],
  ["20", [1, [8, 9, 10]]],
  ["27", [1, [9]]],
  ["30", [0, [10]]],
  ["31", [1, [9]]],
  ["32", [1, [8, 9]]],
  ["33", [1, [9]]],
  ["34", [0, [9]]],
  ["39", [0, [6, 7, 8, 9, 10, 11]]],
  ["40", [1, [9]]],
  ["41", [1, [9]]],
  ["44", [1, [9, 10]]],
  ["45", [0, [8]]],
  ["46", [1, [7, 8, 9]]],
  ["47", [0, [8]]],
  ["48", [0, [9]]],
  ["49", [1, [6, 7, 8, 9, 10, 11]]],
  ["51", [1, [8, 9]]],
  ["52", [0, [10]]],
  ["55", [1, [10, 11]]],
  ["56", [0, [9]]],
  ["60", [1, [8, 9, 10]]],
  ["61", [1, [9]]],
  ["64", [1, [8, 9, 10]]],
  ["65", [0, [8]]],
  ["66", [1, [8, 9]]],
  ["81", [1, [9, 10]]],
  ["82", [1, [8, 9, 10]]],
  ["84", [1, [9, 10]]],
  ["86", [1, [10, 11]]],
  ["90", [1, [10]]],
  ["91", [1, [10]]],
  ["92", [1, [9, 10]]],
  ["94", [1, [9]]],
  ["212", [1, [9]]],
  ["234", [1, [8, 10]]],
  ["254", [1, [9]]],
  ["351", [0, [9]]],
  ["353", [1, [7, 8, 9]]],
  ["380", [1, [9]]],
  ["420", [0, [9]]],
  ["852", [0, [8]]],
  ["886", [1, [8, 9]]],
  ["966", [1, [9]]],
  ["971", [1, [8, 9]]],
  ["972", [1, [8, 9]]],
]);

const EXT = /^(?:extension|ext\.?|x|#)[ \t]*[0-9]{1,6}[ \t]*$/i;

function norm(line: string): string {
  let body = line;
  let i = 0;
  const n = line.length;
  for (; i < n; i++) {
    const c = line.charCodeAt(i);
    const isLetter = (c >= 65 && c <= 90) || (c >= 97 && c <= 122);
    if (isLetter || c === 35) break;
  }
  if (i < n) {
    if (!EXT.test(line.slice(i))) return "INVALID";
    body = line.slice(0, i);
  }
  // characters + strip noise
  let plus = -1;
  let digits = "";
  for (let k = 0; k < body.length; k++) {
    const c = body.charCodeAt(k);
    if (c >= 48 && c <= 57) {
      digits += body[k];
    } else if (c === 43) {
      if (plus >= 0 || digits.length > 0) return "INVALID";
      plus = k;
    } else if (
      c === 32 || c === 9 || c === 45 || c === 46 || c === 47 || c === 40 || c === 41
    ) {
      // noise
    } else {
      return "INVALID";
    }
  }
  if (digits.length === 0) return "INVALID";

  let rest = digits;
  if (plus >= 0) {
    // calling code + national
  } else if (rest.startsWith("00")) {
    rest = rest.slice(2);
    if (rest.length === 0) return "INVALID";
  } else if (rest.startsWith("011")) {
    rest = rest.slice(3);
    if (rest.length === 0) return "INVALID";
  } else if (rest[0] === "0") {
    return "INVALID";
  } else if (rest.length === 10 && rest[0] >= "2" && rest[0] <= "9") {
    return "+1" + rest;
  }
  // calling code
  let code = "";
  let entry: [number, number[]] | undefined;
  for (let len = Math.min(3, rest.length); len >= 1; len--) {
    const cand = rest.slice(0, len);
    const e = CODES.get(cand);
    if (e) {
      code = cand;
      entry = e;
      break;
    }
  }
  if (!entry) return "INVALID";
  const [trunk, lens] = entry;
  let nat = rest.slice(code.length);
  if (trunk === 1 && nat[0] === "0") nat = nat.slice(1);
  if (!lens.includes(nat.length)) return "INVALID";
  if (nat[0] === "0" && code !== "39") return "INVALID";
  if (code === "1" && (nat[0] < "2" || nat[0] > "9")) return "INVALID";
  return "+" + code + nat;
}

const dir = "/input";
const name = readdirSync(dir)[0];
const raw = readFileSync(dir + "/" + name, "utf8");
const lines = raw.split("\n");
if (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
const out: string[] = [];
for (let idx = 0; idx < lines.length; idx++) {
  let ln = lines[idx];
  if (ln.length > 0 && ln.charCodeAt(ln.length - 1) === 13) ln = ln.slice(0, -1);
  out.push(norm(ln));
}
mkdirSync("/output", { recursive: true });
writeFileSync("/output/" + name.replace(/\.in$/, ".out"), out.length ? out.join("\n") + "\n" : "");
