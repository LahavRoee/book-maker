const SIZES = { A5: ['148mm', '210mm'], A4: ['210mm', '297mm'] };
const empty = () => ({ title: '', author: '', cover: '', size: 'A5', pages: [{ text: '', image: '' }] });
const $ = id => document.getElementById(id);
let book = empty();

/* ---- storage: IndexedDB, one record ---- */
const db = new Promise((res, rej) => {
  const r = indexedDB.open('book-maker', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('books');
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
});
const tx = async (mode, fn) => {
  const t = (await db).transaction('books', mode);
  const req = fn(t.objectStore('books'));
  return new Promise((res, rej) => { t.oncomplete = () => res(req.result); t.onerror = t.onabort = () => rej(t.error); });
};
let timer;
function save() {
  clearTimeout(timer);
  timer = setTimeout(() => tx('readwrite', s => s.put(book, 'current'))
    .then(() => $('status').textContent = 'נשמר ✓')
    .catch(() => $('status').textContent = 'השמירה נכשלה, כדאי להוריד גיבוי'), 300);
}

/* ---- images: shrink before storing ---- */
async function readImage(file) {
  const img = await createImageBitmap(file);
  const k = Math.min(1, 1800 / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = img.width * k; c.height = img.height * k;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.85);
}
async function pickImage(input, apply) {
  const f = input.files[0];
  input.value = '';
  if (!f) return;
  try { apply(await readImage(f)); renderAll(); save(); }
  catch (e) { $('status').textContent = 'לא הצלחתי לקרוא את התמונה'; }
}

/* ---- preview (also what gets printed) ---- */
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};
const image = src => { const i = el('img'); i.src = src; i.alt = ''; return i; };
function renderBook() {
  const [w, h] = SIZES[book.size];
  $('pageSize').textContent = `:root{--w:${w};--h:${h}}@page{size:${book.size};margin:0}`;
  const cover = el('article', 'sheet cover');
  if (book.cover) cover.append(image(book.cover));
  cover.append(el('h1', '', book.title || 'שם הספר'), el('p', '', book.author));
  const sheets = book.pages.map((p, i) => {
    const layout = chooseLayout(p);
    const s = el('article', 'sheet ' + layout);
    if (p.image && layout !== 'text-only') s.append(image(p.image));
    s.append(el('div', 'text', p.text), el('span', 'num', String(i + 1)));
    return s;
  });
  $('book').replaceChildren(cover, ...sheets);
  markOverflow();
}
function markOverflow() {
  let n = 0;
  document.querySelectorAll('.sheet:not(.cover)').forEach(s => {
    const t = s.querySelector('.text');
    const over = t.scrollHeight > t.clientHeight + 2 || s.scrollHeight > s.clientHeight + 2;
    s.classList.toggle('overflow', over);
    if (over) n++;
  });
  if (n) $('status').textContent = `⚠️ ${n} עמודים עם טקסט שנחתך`;
}

/* ---- editor ---- */
function renderEditor() {
  $('title').value = book.title;
  $('author').value = book.author;
  $('size').value = book.size;
  $('pages').replaceChildren(...book.pages.map((p, i) => {
    const box = el('div', 'edit');
    const button = (label, fn, off) => {
      const b = el('button', '', label);
      b.disabled = off;
      b.onclick = () => { fn(); renderAll(); save(); };
      return b;
    };
    const move = d => [book.pages[i], book.pages[i + d]] = [book.pages[i + d], book.pages[i]];
    const area = el('textarea');
    area.value = p.text;
    area.placeholder = 'כתבו כאן...';
    area.oninput = () => { p.text = area.value; $('status').textContent = ''; renderBook(); save(); };
    const file = el('input');
    file.type = 'file'; file.accept = 'image/*'; file.hidden = true;
    file.onchange = () => pickImage(file, src => p.image = src);
    const pick = el('label', 'btn', 'תמונה');
    pick.append(file);
    box.append(el('b', '', `עמוד ${i + 1}`),
      button('▲', () => move(-1), i === 0),
      button('▼', () => move(1), i === book.pages.length - 1),
      button('מחיקה', () => { if (confirm('למחוק את העמוד?')) book.pages.splice(i, 1); }, book.pages.length === 1),
      area, pick);
    if (p.image) box.append(button('הסרת תמונה', () => p.image = ''));
    return box;
  }));
}
function renderAll() { $('status').textContent = ''; renderEditor(); renderBook(); }

/* ---- toolbar ---- */
$('title').oninput = e => { book.title = e.target.value; renderBook(); save(); };
$('author').oninput = e => { book.author = e.target.value; renderBook(); save(); };
$('size').onchange = e => { book.size = e.target.value; renderAll(); save(); };
$('coverImg').onchange = e => pickImage(e.target, src => book.cover = src);
$('coverClear').onclick = () => { book.cover = ''; renderAll(); save(); };
$('addPage').onclick = () => { book.pages.push({ text: '', image: '' }); renderAll(); save(); };
$('print').onclick = () => print();
$('reset').onclick = () => {
  if (confirm('להתחיל ספר חדש? הספר הנוכחי יימחק. אפשר להוריד קודם גיבוי.')) { book = empty(); renderAll(); save(); }
};
$('export').onclick = () => {
  const a = el('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(book)], { type: 'application/json' }));
  a.download = (book.title || 'book') + '.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
// a backup file is untrusted: keep only known fields, and only embedded images
const str = v => typeof v === 'string' ? v : '';
const img = v => str(v).startsWith('data:image/') ? v : '';
$('import').onchange = async e => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    if (!Array.isArray(d.pages) || !d.pages.length) throw new Error('bad file');
    if (!confirm('לשחזר מהקובץ? הספר הנוכחי יוחלף.')) return;
    book = { title: str(d.title), author: str(d.author), cover: img(d.cover), size: d.size === 'A4' ? 'A4' : 'A5',
      pages: d.pages.map(p => ({ text: str(p.text), image: img(p.image) })) };
    renderAll(); save();
  } catch (err) { $('status').textContent = 'קובץ הגיבוי לא תקין'; }
};

tx('readonly', s => s.get('current'))
  .then(saved => { if (saved) book = saved; })
  .catch(() => {})
  .finally(renderAll);
// images decode after insertion, so measure again once they load
$('book').addEventListener('load', markOverflow, true);
