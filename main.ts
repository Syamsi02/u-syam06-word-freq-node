const fs = require('fs');
const inDir = process.argv[2] || '/input';
const outDir = process.argv[3] || '/output';
const name = fs.readdirSync(inDir)[0];
const buf = fs.readFileSync(inDir + '/' + name);
const n = buf.length;

// Open-addressing table keyed by word bytes inside buf (exact compare on
// probe, so hash collisions can never merge distinct words).
let cap = 1024;
while (cap < n / 16) cap <<= 1;
let table = new Int32Array(cap).fill(-1);
let mask = cap - 1;
let starts = new Int32Array(cap);
let lens = new Int32Array(cap);
let counts = new Int32Array(cap);
let hashes = new Int32Array(cap);
let distinct = 0;

function grow() {
  const old = table;
  cap <<= 1;
  mask = cap - 1;
  table = new Int32Array(cap).fill(-1);
  const ns = new Int32Array(cap); ns.set(starts); starts = ns;
  const nl = new Int32Array(cap); nl.set(lens); lens = nl;
  const nc = new Int32Array(cap); nc.set(counts); counts = nc;
  const nh = new Int32Array(cap); nh.set(hashes); hashes = nh;
  for (let e = 0; e < distinct; e++) {
    let slot = hashes[e] & mask;
    while (table[slot] !== -1) slot = (slot + 1) & mask;
    table[slot] = e;
  }
}

let i = 0;
while (i < n) {
  let c = buf[i];
  if (c < 97 || c > 122) { i++; continue; }
  const start = i;
  let h = 2166136261;
  while (i < n) {
    c = buf[i];
    if (c < 97 || c > 122) break;
    h = Math.imul(h ^ c, 16777619);
    i++;
  }
  const len = i - start;
  const mix = h ^ (h >>> 13);
  let slot = mix & mask;
  for (;;) {
    const e = table[slot];
    if (e === -1) {
      if (distinct * 2 >= cap) {
        grow();
        slot = mix & mask;
        while (table[slot] !== -1) slot = (slot + 1) & mask;
      }
      table[slot] = distinct;
      starts[distinct] = start;
      lens[distinct] = len;
      counts[distinct] = 1;
      hashes[distinct] = mix;
      distinct++;
      break;
    }
    if (lens[e] === len) {
      const s = starts[e];
      let same = true;
      for (let k = 0; k < len; k++) {
        if (buf[s + k] !== buf[start + k]) { same = false; break; }
      }
      if (same) { counts[e]++; break; }
    }
    slot = (slot + 1) & mask;
  }
}

// Lexicographic byte order between entries a and b: negative if a first.
function lexCmp(a, b) {
  const sa = starts[a], sb = starts[b];
  const la = lens[a], lb = lens[b];
  const m = la < lb ? la : lb;
  for (let k = 0; k < m; k++) {
    const d = buf[sa + k] - buf[sb + k];
    if (d !== 0) return d;
  }
  return la - lb;
}

// Keep the best ten, sorted by count desc then word asc.
const top = [];
for (let e = 0; e < distinct; e++) {
  const ce = counts[e];
  if (top.length === 10) {
    const last = top[9];
    if (ce < counts[last]) continue;
    if (ce === counts[last] && lexCmp(e, last) > 0) continue;
  }
  let pos = top.length;
  while (pos > 0) {
    const o = top[pos - 1];
    if (counts[o] > ce) break;
    if (counts[o] === ce && lexCmp(o, e) < 0) break;
    pos--;
  }
  top.splice(pos, 0, e);
  if (top.length > 10) top.length = 10;
}

let out = '';
for (const e of top) {
  out += buf.toString('latin1', starts[e], starts[e] + lens[e]) + ' ' + counts[e] + '\n';
}
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(outDir + '/' + name.replace(/\.in$/, '.out'), out);
