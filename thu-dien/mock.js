// mock GAS cho test node / trình duyệt
function makeEnv() {
  const props = {}, books = {}, DEM = { doc: 0, mo: 0 };
  function mkSheet(name) {
    const d = []; let nm = name;
    const sh = {
      d, getName: () => nm, setName: n => { nm = n; }, setFrozenRows() { },
      getLastRow: () => { for (let i = d.length; i > 0; i--) if ((d[i - 1] || []).some(x => x !== '' && x != null)) return i; return 0; },
      insertRowBefore(i) { d.splice(i - 1, 0, []); }, deleteRow(i) { d.splice(i - 1, 1); },
      getRange(r, c, nr, nc) {
        if (typeof r === 'string') return { setNumberFormat() { return this; } };
        nr = nr || 1; nc = nc || 1;
        const cell = (i, j) => { while (d.length < r + i) d.push([]); const row = d[r - 1 + i]; return [row, c - 1 + j]; };
        return {
          getValues() { if ((nc || 1) >= 5) DEM.doc++; const o = []; for (let i = 0; i < nr; i++) { const row = []; for (let j = 0; j < nc; j++) { const x = (d[r - 1 + i] || [])[c - 1 + j]; row.push(x == null ? '' : x); } o.push(row); } return o; },
          setValues(v) { v.forEach((row, i) => row.forEach((x, j) => { const [R, k] = cell(i, j); R[k] = x; })); return this; },
          setValue(x) { const [R, k] = cell(0, 0); R[k] = x; return this; },
          clearContent() { for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) { const [R, k] = cell(i, j); R[k] = ''; } return this; },
          setFontWeight() { return this; }, setNumberFormat() { return this; }, setBackground() { return this; }, copyTo() { return this; },
          getFormulas() { return this.getValues().map(r => r.map(x => typeof x === 'string' && x[0] === '=' ? x : '')); },
          getFormula() { return this.getFormulas()[0][0]; }, setFormula(x) { return this.setValue(x); }
        };
      }
    };
    return sh;
  }
  function mkBook(title) {
    const id = 'B' + Object.keys(books).length, sheets = [mkSheet('Trang tính1')];
    const b = { getId: () => id, getUrl: () => 'https://docs.google.com/spreadsheets/d/' + id, getName: () => title, getSheets: () => sheets,
      getSheetByName: n => sheets.find(s => s.getName() === n) || null, insertSheet: n => { const s = mkSheet(n); sheets.push(s); return s; } };
    books[id] = b; return b;
  }
  const pad = n => String(n).padStart(2, '0');
  return {
    props, books, dem: DEM,
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = v; }, deleteProperty: k => { delete props[k]; } }) },
    SpreadsheetApp: { CopyPasteType: { PASTE_FORMAT: 'f' }, create: t => mkBook(t), openById: id => { DEM.mo++; if (!books[id]) throw new Error('no'); return books[id]; } },
    LockService: { getScriptLock: () => ({ waitLock() { }, releaseLock() { } }) },
    CacheService: (() => { const box = {}; return { getScriptCache: () => ({
      get: k => box[k] == null ? null : box[k],
      getAll: ks => { const o = {}; ks.forEach(k => { if (box[k] != null) o[k] = box[k]; }); return o; },
      put: (k, v) => { box[k] = v; }, putAll: o => { Object.keys(o).forEach(k => { box[k] = o[k]; }); },
      remove: k => { delete box[k]; } }), _box: box }; })(),
    Utilities: { formatDate: (d, tz, f) => f.replace('dd', pad(d.getDate())).replace('MM', pad(d.getMonth() + 1)).replace('yyyy', d.getFullYear()).replace('HH', pad(d.getHours())).replace('mm', pad(d.getMinutes())) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: t => ({ t, setMimeType() { return this; } }) }
  };
}
if (typeof module !== 'undefined') module.exports = makeEnv;
