// Fastest nested-JSON-to-dotted-CSV flattener.
// Single-pass scanner over the input text (no JSON.parse of the whole file):
// unescaped strings and numbers are sliced out raw (numbers are already in
// JSON.stringify form), escaped strings are decoded with JSON.parse on just
// that token, and arrays are copied as compact text (whitespace outside
// strings removed), which the rules guarantee equals JSON.stringify(array).
// Column paths are interned in a key tree so repeated row shapes never
// rebuild dotted names; dotted keys colliding with nested paths merge via
// the name->index map. Rows are emitted with comma gaps, never materialising
// a full-width sparse array.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
const name = readdirSync('/input')[0];
const s = readFileSync('/input/' + name, 'utf8');
const n = s.length;
let i = 0;
const colIndex = new Map(), colNames = [];
const root = { kids: new Map(), col: -1, name: '' };
const NEEDS_QUOTE = /[,"\n\r]/;
const csvCell = v => NEEDS_QUOTE.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
function intern(cname){ let idx=colIndex.get(cname); if(idx===undefined){idx=colNames.length;colIndex.set(cname,idx);colNames.push(cname);} return idx; }
function skipWs(){ while(i<n){ const c=s.charCodeAt(i); if(c===32||c===10||c===9||c===13) i++; else break; } }
// s[i] === '"'; returns decoded string, advances past closing quote
function parseString(){
  const start = i;
  i++;
  let j = i;
  while (j < n) {
    const c = s.charCodeAt(j);
    if (c === 34) { const out = s.slice(i, j); i = j + 1; return out; }
    if (c === 92) break;
    j++;
  }
  // escaped: find end, decode natively
  j = i;
  while (j < n) {
    const c = s.charCodeAt(j);
    if (c === 92) { j += 2; continue; }
    if (c === 34) break;
    j++;
  }
  const out = JSON.parse(s.slice(start, j + 1));
  i = j + 1;
  return out;
}
// s[i] === '['; returns compact array text (whitespace outside strings removed)
function parseArrayText(){
  const start = i;
  let depth = 0, j = i, segStart = i, parts = null;
  while (j < n) {
    const c = s.charCodeAt(j);
    if (c === 34) { // skip string
      j++;
      while (j < n) { const d = s.charCodeAt(j); if (d === 92) { j += 2; continue; } if (d === 34) break; j++; }
      j++;
      continue;
    }
    if (c === 91 || c === 123) depth++;
    else if (c === 93 || c === 125) { depth--; if (depth === 0) { j++; break; } }
    else if (c === 32 || c === 10 || c === 9 || c === 13) {
      if (parts === null) parts = [];
      if (j > segStart) parts.push(s.slice(segStart, j));
      j++;
      while (j < n) { const d = s.charCodeAt(j); if (d===32||d===10||d===9||d===13) j++; else break; }
      segStart = j;
      continue;
    }
    j++;
  }
  i = j;
  if (parts === null) return s.slice(start, j);
  if (j > segStart) parts.push(s.slice(segStart, j));
  return parts.join('');
}
function parseObject(node, out){
  i++; // {
  skipWs();
  if (s.charCodeAt(i) === 125) { i++; return; }
  const kids = node.kids;
  for (;;) {
    skipWs();
    const key = parseString();
    let child = kids.get(key);
    if (child === undefined) {
      child = { kids: new Map(), col: -1, name: node === root ? key : node.name + '.' + key };
      kids.set(key, child);
    }
    skipWs(); i++; // :
    skipWs();
    const c = s.charCodeAt(i);
    if (c === 123) parseObject(child, out);
    else {
      if (child.col < 0) child.col = intern(child.name);
      if (c === 34) out.push([child.col, csvCell(parseString())]);
      else if (c === 91) out.push([child.col, csvCell(parseArrayText())]);
      else if (c === 116) { i += 4; out.push([child.col, 'true']); }
      else if (c === 102) { i += 5; out.push([child.col, 'false']); }
      else if (c === 110) { i += 4; out.push([child.col, '']); }
      else { const st = i; while (i < n) { const d = s.charCodeAt(i); if ((d>=48&&d<=57)||d===45||d===43||d===46||d===101||d===69) i++; else break; } out.push([child.col, s.slice(st, i)]); }
    }
    skipWs();
    if (s.charCodeAt(i) === 44) { i++; continue; }
    i++; // }
    return;
  }
}
skipWs(); i++; // [
const flatRows = [];
skipWs();
if (s.charCodeAt(i) !== 93) {
  for (;;) {
    skipWs();
    const out = [];
    parseObject(root, out);
    flatRows.push(out);
    skipWs();
    if (s.charCodeAt(i) === 44) { i++; continue; }
    break;
  }
}
const order = colNames.map((_, k) => k).sort((a, b) => colNames[a] < colNames[b] ? -1 : colNames[a] > colNames[b] ? 1 : 0);
const pos = new Int32Array(colNames.length);
const headerCells = new Array(colNames.length);
for (let k = 0; k < order.length; k++) { pos[order[k]] = k; headerCells[k] = csvCell(colNames[order[k]]); }
const ncols = colNames.length;
const parts = [headerCells.join(',')];
for (let r = 0; r < flatRows.length; r++) {
  const entries = flatRows[r];
  for (let k = 0; k < entries.length; k++) entries[k][0] = pos[entries[k][0]];
  entries.sort((a, b) => a[0] - b[0]);
  let line = '', prev = -1;
  for (let k = 0; k < entries.length; k++) {
    const idx = entries[k][0];
    line += ','.repeat(prev < 0 ? idx : idx - prev) + entries[k][1];
    prev = idx;
  }
  line += ','.repeat(entries.length ? ncols - 1 - prev : Math.max(ncols - 1, 0));
  parts.push(line);
}
const id = name.endsWith('.in') ? name.slice(0, -3) : name;
writeFileSync('/output/' + id + '.out', parts.join('\n') + '\n');
