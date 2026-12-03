/* Renders publications.html from references.bib.
   Optional fields in a BibTeX entry (separate several URLs in one field with a space):
     selected   = {true}      also list under "Selected Publications"
     websection = {preprint}  journal, conference, preprint, proceedings, chapter,
                              abstract, report, thesis, dataset, or hide
     code, data, web, preprint, handle, link, abstracturl = {https://...}  extra links  */
(function () {
  'use strict';
  const SECTIONS = [
    ['journal', 'journal-articles', 'Journal Articles'],
    ['conference', 'conference-articles', 'Conferences and Workshop'],
    ['preprint', 'preprints', 'Preprints'],
    ['proceedings', 'edited-proceedings', 'Edited Proceedings'],
    ['chapter', 'book-chapters', 'Book Chapters'],
    ['abstract', 'abstracts', 'Abstracts'],
    ['report', 'research-reports', 'Technical Reports'],
    ['thesis', 'theses', 'Theses'],
    ['dataset', 'datasets', 'Datasets and Software'],
    ['other', 'other', 'Other'],
    ['review', 'peer-review', 'Peer Review']];
  const TYPES = {
    article: 'journal', inproceedings: 'conference', conference: 'conference', incollection: 'conference',
    proceedings: 'proceedings', book: 'proceedings', inbook: 'chapter', techreport: 'report', phdthesis: 'thesis',
    mastersthesis: 'thesis', dataset: 'dataset', unpublished: 'preprint'
  };
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  function parse(src) {
    const entries = [], macros = {};
    MONTHS.forEach(m => { macros[m.slice(0, 3).toLowerCase()] = m; });
    let i = 0;
    const space = () => { while (/[\s,]/.test(src[i] || '')) i++; };
    function block(open, close) {          // reads a balanced {...} or "..."
      let depth = 0; const start = ++i;
      for (; i < src.length; i++) {
        const c = src[i];
        if (c === '\\') { i++; continue; }
        if (c === close && depth === 0) return src.slice(start, i++);
        if (c === '{') depth++; else if (c === '}') depth--;
      }
      throw new Error('Unclosed value near: ' + src.slice(start, start + 60));
    }
    function value() {
      let out = '';
      for (; ;) {
        while (/\s/.test(src[i])) i++;
        if (src[i] === '{') out += block('{', '}');
        else if (src[i] === '"') out += block('"', '"');
        else {
          const m = /^[^\s,#{}()"]+/.exec(src.slice(i, i + 200));
          if (!m) throw new Error('Bad value near: ' + src.slice(i, i + 60));
          i += m[0].length; const key = m[0].toLowerCase();
          out += key in macros ? macros[key] : m[0];
        }
        while (/\s/.test(src[i])) i++;
        if (src[i] !== '#') return out;
        i++;
      }
    }
    const head = /@(\w+)\s*\{/g; let m;
    while ((head.lastIndex = i, m = head.exec(src))) {
      const type = m[1].toLowerCase(); i = head.lastIndex - 1;
      if (type === 'comment' || type === 'preamble') { block('{', '}'); continue; }
      i++;
      const entry = { type, fields: {} };
      if (type !== 'string') {
        const comma = src.indexOf(',', i); entry.key = src.slice(i, comma).trim(); i = comma + 1;
      }
      for (; ;) {
        space();
        if (src[i] === '}') { i++; break; }
        const f = /^([^\s=,{}]+)\s*=/.exec(src.slice(i, i + 200));
        if (!f) throw new Error('Cannot read entry ' + (entry.key || '') + ' near: ' + src.slice(i, i + 60));
        i += f[0].length;
        const name = f[1].toLowerCase(), v = value();
        if (type === 'string') macros[name] = v; else entry.fields[name] = v;
      }
      if (type !== 'string') entries.push(entry);
    }
    return entries;
  }

  const ACCENTS = { '"': '̈', "'": '́', '`': '̀', '^': '̂', '~': '̃', c: '̧', v: '̌' };
  function tex(s) {
    return (s || '')
      .replace(/\\ss\b\s?(\{\})?/g, 'ß')
      .replace(/\\textquotesingle\s?(\{\})?/g, '’')
      .replace(/\\textunderscore\s?(\{\})?/g, '_')
      .replace(/\\(["'`^~])\s*\{?([A-Za-z])\}?/g, (_, a, l) => (l + ACCENTS[a]).normalize('NFC'))
      .replace(/\\([cv])(?:\s*\{([A-Za-z])\}|\s+([A-Za-z]))/g, (_, a, x, y) => ((x || y) + ACCENTS[a]).normalize('NFC'))
      .replace(/\\(?:textbf|textit|emph|texttt|textsc|url)\s*(?=\{)/g, '')
      .replace(/\\([&%#_$])/g, '$1')
      .replace(/(?<!\\)~/g, ' ')
      .replace(/---/g, '—').replace(/--/g, '–').replace(/``|''/g, '"')
      .replace(/[{}]/g, '').replace(/\s+/g, ' ').trim();
  }

  function names(raw) {
    const parts = []; let depth = 0, last = 0;
    for (let i = 0; i < (raw || '').length; i++) {
      if (raw[i] === '{') depth++; else if (raw[i] === '}') depth--;
      else if (!depth) {
        const m = /^\s+and\s+/.exec(raw.slice(i, i + 12));
        if (m) { parts.push(raw.slice(last, i)); i += m[0].length - 1; last = i + 1; }
      }
    }
    parts.push(raw || '');
    parts[parts.length - 1] = (raw || '').slice(last);
    return parts.map(p => {
      const c = p.split(',').map(x => x.trim());
      return tex(c.length === 2 ? c[1] + ' ' + c[0] : c.length === 3 ? c[2] + ' ' + c[0] + ' ' + c[1] : p);
    }).filter(Boolean).map(n => n === 'others' ? 'et al.' : n);
  }

  function safeUrl(u) {
    u = (u || '').replace(/\\([&%#_~])/g, '$1').replace(/[{}]/g, '').trim();
    if (/^www\./i.test(u)) u = 'http://' + u;
    return /^https?:\/\//i.test(u) ? u : '';
  }

  function format(e) {
    const f = e.fields, t = k => tex(f[k]);
    const editorsLead = !f.author && f.editor;
    const people = names(editorsLead ? f.editor : f.author);
    const authors = people.join(', ') + (editorsLead ? (people.length > 1 ? ' (eds.)' : ' (ed.)') : '');
    let title = t('title'), container = t('journal') || t('booktitle');
    if (e.type === 'inbook' && f.chapter && !/^\d+$/.test(t('chapter'))) { title = t('chapter'); container = t('title'); }
    const year = (f.year || f.date || '').match(/\d{4}/);
    let month = t('month');
    if (/^\d{1,2}$/.test(month)) month = MONTHS[month - 1] || '';
    const monthIndex = MONTHS.findIndex(x => month.toLowerCase().includes(x.slice(0, 3).toLowerCase()));
    const type = e.type === 'phdthesis' ? 'PhD thesis' : '';
    const venue = [container, !f.author ? '' : f.editor ? 'edited by ' + names(f.editor).join(', ') : '', type,
      t('school'), t('institution'), t('series'),
      f.volume ? 'vol. ' + t('volume') : '', f.number ? 'no. ' + t('number') : '', f.pages ? 'pp. ' + t('pages') : '',
      t('publisher'), container ? '' : t('howpublished'), t('address'), t('note'),
      [month, year ? year[0] : ''].filter(Boolean).join(' ')].filter(Boolean).map(x => x.replace(/\.$/, '')).join(', ');
    const links = [];
    const add = (label, url, tip) => { url = safeUrl(url); if (url && !links.some(l => l.url === url)) links.push({ label, url, tip }); };
    const doi = t('doi').replace(/^(https?:\/\/(dx\.)?doi\.org\/|doi:)\s*/i, '');
    const rawDoi = (f.doi || '').replace(/[{}\\]/g, '').trim().replace(/^(https?:\/\/(dx\.)?doi\.org\/|doi:)\s*/i, '');
    if (rawDoi) add('DOI', 'https://doi.org/' + rawDoi, doi);
    [['code', 'Code'], ['data', 'Data'], ['web', 'Website'], ['preprint', 'Preprint'], ['handle', 'Handle'], ['link', 'Link'], ['abstracturl', 'Abstract']]
      .forEach(([k, label]) => (f[k] || '').trim().split(/\s+/).forEach(u => add(label, u)));
    if (!links.some(l => ['DOI', 'Website', 'Link', 'Handle'].includes(l.label))) add('Link', f.url);
    let section = t('websection').toLowerCase() || TYPES[e.type] || 'other';
    if (section !== 'hide' && !SECTIONS.some(s => s[0] === section)) section = 'other';
    return {
      key: e.key, title: title.replace(/\.$/, ''), authors, venue, links, section,
      selected: /^(true|yes|1)$/i.test(t('selected')), year: year ? +year[0] : 0, month: monthIndex
    };
  }

  const prepare = src => parse(src).map(format).filter(p => p.section !== 'hide')
    .sort((a, b) => b.year - a.year || b.month - a.month || a.title.localeCompare(b.title));

  if (typeof module !== 'undefined') module.exports = { parse, prepare, tex };
  if (typeof document === 'undefined') return;

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;   // textContent: BibTeX is never read as HTML
    return n;
  }
  function item(p) {
    const li = el('li');
    li.append(el('div', 'pub-title', p.title));
    const a = el('div', 'pub-authors');
    p.authors.split(/(Frank\s+Kr(?:ü|ue|u)ger|\bF\. Krüger)/).forEach((s, i) => a.append(i % 2 ? el('span', 'me', s) : s));
    li.append(a);
    if (p.venue) li.append(el('div', 'pub-venue', p.venue));
    if (p.links.length) {
      const d = el('div', 'pub-links');
      p.links.forEach(l => {
        const x = el('a', '', l.label); x.href = l.url;
        x.setAttribute('aria-label', l.label + ': ' + p.title);
        if (l.tip) x.title = l.tip;
        d.append(x, ' ');
      });
      li.append(d);
    }
    return li;
  }
  const list = items => { const u = el('ul', 'pubs'); u.append(...items.map(item)); return u; };

  async function render() {
    const out = document.getElementById('pub-list'), toc = document.getElementById('pub-toc');
    try {
      const response = await fetch('references.bib', { cache: 'no-cache' });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const pubs = prepare(new TextDecoder('utf-8').decode(await response.arrayBuffer()));
      if (!pubs.length) throw new Error('No entries found');
      out.textContent = '';
      const section = (id, name, items) => {
        if (!items.length) return;
        const h = el('h2', '', name); h.id = id; out.append(h);
        out.append(list(items));
        const li = el('li'), a = el('a', '', name); a.href = '#' + id; li.append(a); toc.append(li);
      };
      section('selected-publications', 'Selected Publications', pubs.filter(p => p.selected));
      SECTIONS.forEach(([k, id, name]) => section(id, name, pubs.filter(p => p.section === k)));
      const target = location.hash && document.getElementById(location.hash.slice(1));
      if (target) {   // wait for the font, otherwise the text reflows after scrolling
        void out.offsetHeight;
        if (document.fonts) await document.fonts.ready;
        target.scrollIntoView({ behavior: 'instant' });
      }
    } catch (error) {
      console.error(error);
      out.textContent = 'The publication list could not be loaded. ';
      const a = el('a', '', 'Open the BibTeX file'); a.href = 'references.bib'; out.append(a);
    }
  }
  render();
})();
