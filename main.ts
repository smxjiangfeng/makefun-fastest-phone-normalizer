// Fastest Phone Normalizer — byte-level pass over /input/<id>.in.
// Plain JavaScript syntax kept valid as TypeScript (no annotations), so it runs
// whether Node treats the file as CommonJS or ESM.

const fs =
  typeof require === 'function'
    ? require('node:fs')
    : process.getBuiltinModule('node:fs');

// ---------------------------------------------------------------------------
// The table of 46 calling codes: [code, hasTrunkZero, national lengths]
// ---------------------------------------------------------------------------
const TABLE = [
  [1, 0, [10]],
  [20, 1, [8, 9, 10]],
  [27, 1, [9]],
  [30, 0, [10]],
  [31, 1, [9]],
  [32, 1, [8, 9]],
  [33, 1, [9]],
  [34, 0, [9]],
  [39, 0, [6, 7, 8, 9, 10, 11]],
  [40, 1, [9]],
  [41, 1, [9]],
  [44, 1, [9, 10]],
  [45, 0, [8]],
  [46, 1, [7, 8, 9]],
  [47, 0, [8]],
  [48, 0, [9]],
  [49, 1, [6, 7, 8, 9, 10, 11]],
  [51, 1, [8, 9]],
  [52, 0, [10]],
  [55, 1, [10, 11]],
  [56, 0, [9]],
  [60, 1, [8, 9, 10]],
  [61, 1, [9]],
  [64, 1, [8, 9, 10]],
  [65, 0, [8]],
  [66, 1, [8, 9]],
  [81, 1, [9, 10]],
  [82, 1, [8, 9, 10]],
  [84, 1, [9, 10]],
  [86, 1, [10, 11]],
  [90, 1, [10]],
  [91, 1, [10]],
  [92, 1, [9, 10]],
  [94, 1, [9]],
  [212, 1, [9]],
  [234, 1, [8, 10]],
  [254, 1, [9]],
  [351, 0, [9]],
  [353, 1, [7, 8, 9]],
  [380, 1, [9]],
  [420, 0, [9]],
  [852, 0, [8]],
  [886, 1, [8, 9]],
  [966, 1, [9]],
  [971, 1, [8, 9]],
  [972, 1, [8, 9]],
];

const IS_CODE = new Uint8Array(1000);
const HAS_TRUNK = new Uint8Array(1000);
const LENGTH_MASK = new Uint32Array(1000);
for (let t = 0; t < TABLE.length; t++) {
  const code = TABLE[t][0];
  IS_CODE[code] = 1;
  HAS_TRUNK[code] = TABLE[t][1];
  let mask = 0;
  const lens = TABLE[t][2];
  for (let k = 0; k < lens.length; k++) mask |= 1 << lens[k];
  LENGTH_MASK[code] = mask;
}

// Step 1 markers, lowercase (35 stands for # and is matched exactly).
const M_X = [120];
const M_EXTDOT = [101, 120, 116, 46];
const M_EXTENSION = [101, 120, 116, 101, 110, 115, 105, 111, 110];
const M_EXT = [101, 120, 116];
const M_HASH = [35];
const MARKERS = [M_X, M_EXTDOT, M_EXTENSION, M_EXT, M_HASH];

function lower(b) {
  return b >= 65 && b <= 90 ? b + 32 : b;
}

// A tail is an extension only when it is exactly
// marker [spaces/tabs] 1..6 digits [spaces/tabs] end-of-line.
function tailOK(b, i, end) {
  for (let m = 0; m < MARKERS.length; m++) {
    const pat = MARKERS[m];
    const len = pat.length;
    if (i + len > end) continue;
    let ok = true;
    for (let k = 0; k < len; k++) {
      const pc = pat[k];
      const bc = b[i + k];
      if (pc === 35 ? bc !== 35 : lower(bc) !== pc) {
        ok = false;
        break;
      }
    }
    if (!ok) continue;
    let p = i + len;
    while (p < end) {
      const c = b[p];
      if (c === 32 || c === 9) p++;
      else break;
    }
    let cnt = 0;
    while (p < end) {
      const c = b[p];
      if (c >= 48 && c <= 57) {
        p++;
        cnt++;
      } else break;
    }
    if (cnt < 1 || cnt > 6) continue;
    while (p < end) {
      const c = b[p];
      if (c === 32 || c === 9) p++;
      else break;
    }
    if (p === end) return true;
  }
  return false;
}

const digits = new Uint8Array(256);

// Converts one line [ls, le) of the input buffer, writing its answer at out[w].
// Returns the new write position.
function convertLine(buf, ls, le, out, w) {
  // --- step 1: the extension ------------------------------------------------
  let cut = -1;
  for (let p = ls; p < le; p++) {
    const c = buf[p];
    if ((c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c === 35) {
      cut = p;
      break;
    }
  }
  let end = le;
  if (cut >= 0) {
    if (!tailOK(buf, cut, le)) {
      out[w++] = 73; out[w++] = 78; out[w++] = 86; out[w++] = 65;
      out[w++] = 76; out[w++] = 73; out[w++] = 68; out[w++] = 10;
      return w;
    }
    end = cut;
  }

  // --- step 2: the characters ----------------------------------------------
  let dn = 0;
  let hasPlus = 0;
  let sawDigit = false;
  for (let p = ls; p < end; p++) {
    const c = buf[p];
    if (c >= 48 && c <= 57) {
      digits[dn++] = c - 48;
      sawDigit = true;
    } else if (c === 43) {
      // a second +, or a + with a digit anywhere before it
      if (hasPlus || sawDigit) {
        out[w++] = 73; out[w++] = 78; out[w++] = 86; out[w++] = 65;
        out[w++] = 76; out[w++] = 73; out[w++] = 68; out[w++] = 10;
        return w;
      }
      hasPlus = 1;
    } else if (
      c !== 32 && c !== 9 && c !== 45 && c !== 46 &&
      c !== 47 && c !== 40 && c !== 41
    ) {
      out[w++] = 73; out[w++] = 78; out[w++] = 86; out[w++] = 65;
      out[w++] = 76; out[w++] = 73; out[w++] = 68; out[w++] = 10;
      return w;
    }
  }
  if (!sawDigit) {
    out[w++] = 73; out[w++] = 78; out[w++] = 86; out[w++] = 65;
    out[w++] = 76; out[w++] = 73; out[w++] = 68; out[w++] = 10;
    return w;
  }

  // --- step 3: the international prefix ------------------------------------
  let start = 0;
  if (!hasPlus) {
    if (digits[0] === 0) {
      if (dn >= 2 && digits[1] === 0) {
        start = 2; // 00
      } else if (dn >= 3 && digits[1] === 1 && digits[2] === 1) {
        start = 3; // 011
      } else {
        out[w++] = 73; out[w++] = 78; out[w++] = 86; out[w++] = 65;
        out[w++] = 76; out[w++] = 73; out[w++] = 68; out[w++] = 10;
        return w; // a trunk 0 that names no country
      }
    } else if (dn === 10 && digits[0] >= 2) {
      // ten digits, first 2..9: a North American number
      out[w++] = 43;
      out[w++] = 49;
      for (let k = 0; k < 10; k++) out[w++] = 48 + digits[k];
      out[w++] = 10;
      return w;
    }
  }

  // --- step 4: the calling code --------------------------------------------
  const rem = dn - start;
  let code = 0;
  // No calling code begins with 0, so a leading 0 fits no code at all; the
  // guard also keeps a numeric lookup from reading "082" as 82.
  if (digits[start] !== 0) {
    if (rem >= 3) {
      const v = digits[start] * 100 + digits[start + 1] * 10 + digits[start + 2];
      if (IS_CODE[v]) code = v;
    }
    if (code === 0 && rem >= 2) {
      const v = digits[start] * 10 + digits[start + 1];
      if (IS_CODE[v]) code = v;
    }
    if (code === 0 && rem >= 1) {
      const v = digits[start];
      if (IS_CODE[v]) code = v;
    }
  }

  // --- steps 5 to 7 --------------------------------------------------------
  if (code !== 0) {
    const codeLen = code >= 100 ? 3 : code >= 10 ? 2 : 1;
    const codeEnd = start + codeLen;
    let ns = codeEnd;
    let nl = dn - ns;
    if (HAS_TRUNK[code] && nl > 0 && digits[ns] === 0) {
      ns++;
      nl--;
    }
    if (
      nl > 0 &&
      (LENGTH_MASK[code] & (1 << nl)) !== 0 &&
      (code === 1 ? digits[ns] >= 2 : digits[ns] !== 0 || code === 39)
    ) {
      out[w++] = 43;
      for (let k = start; k < codeEnd; k++) out[w++] = 48 + digits[k];
      for (let k = ns; k < dn; k++) out[w++] = 48 + digits[k];
      out[w++] = 10;
      return w;
    }
  }

  out[w++] = 73; out[w++] = 78; out[w++] = 86; out[w++] = 65;
  out[w++] = 76; out[w++] = 73; out[w++] = 68; out[w++] = 10;
  return w;
}

function main() {
  const inDir = process.env.PHONE_IN || '/input';
  const outDir = process.env.PHONE_OUT || '/output';

  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

  const names = fs.readdirSync(inDir);
  let ins = names.filter((n) => n.endsWith('.in'));
  if (ins.length === 0) ins = names;

  for (let f = 0; f < ins.length; f++) {
    const name = ins[f];
    const buf = fs.readFileSync(inDir + '/' + name);
    const out = Buffer.allocUnsafe(buf.length * 4 + 16);
    const n = buf.length;
    let w = 0;
    let ls = 0;
    while (ls < n) {
      let le = ls;
      while (le < n && buf[le] !== 10) le++;
      let lineEnd = le;
      if (lineEnd > ls && buf[lineEnd - 1] === 13) lineEnd--;
      w = convertLine(buf, ls, lineEnd, out, w);
      ls = le + 1;
    }
    const base = name.endsWith('.in') ? name.slice(0, -3) : name.replace(/\.[^.]*$/, '');
    fs.writeFileSync(outDir + '/' + base + '.out', out.subarray(0, w));
  }
}

main();
