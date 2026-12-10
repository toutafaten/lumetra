'use strict';
/* Lumetra – espace Enseignant (SPA) : tableau de bord, classes, dossiers élèves, progression,
   exercices, IA (validation par l'enseignant), rapports, notifications, paramètres. */
const BOOT = window.BOOT, ME = BOOT.user;
const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = d => d ? String(d).slice(0, 10) : '—', fmtT = d => d ? String(d).slice(0, 16).replace('T', ' ') : '—';
const nice = s => String(s).replace(/_/g, ' ').replace(/^./, c => c.toUpperCase()), tr = k => (I[k] ? t(k) : nice(k));
const fill = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k] ?? '');
const sc = n => n == null ? '#bbb' : n >= 70 ? '#2E9B54' : n >= 50 ? '#E8A21A' : '#C62D3F';
const SK = ['grammar', 'vocabulary', 'reading', 'writing', 'listening'];
const CLS = ['excellent_progress', 'good_progress', 'needs_support', 'individual_followup'];
const CC = { excellent_progress: '#2E9B54', good_progress: '#4F7CC4', needs_support: '#E8A21A', individual_followup: '#C62D3F', no_data: '#bbb' };
let L = {}, ROWS = {}, YEAR = null;

function toast(m, bad) { const d = document.createElement('div'); d.className = 'toast' + (bad ? ' bad' : ''); d.textContent = m; document.body.appendChild(d); setTimeout(() => d.remove(), 3500); }
async function api(r, o = {}) {
  const u = new URL('api.php', location.href); u.searchParams.set('r', r);
  if (YEAR) u.searchParams.set('annee', YEAR);
  for (const [k, v] of Object.entries(o.q || {})) if (v !== '' && v != null) u.searchParams.set(k, v);
  const init = { method: o.method || 'GET', headers: { 'X-CSRF': BOOT.csrf }, credentials: 'same-origin' };
  if (o.form) init.body = o.form; else if (o.body) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(o.body); }
  const res = await fetch(u, init);
  if (res.status === 401) { location.href = '../login.php'; throw { error: 'unauthenticated' }; }
  const d = await res.json().catch(() => ({ error: 'server' }));
  if (!res.ok) { toast(tr(d.error || 'server'), true); throw d; }
  return d;
}
const send = (r, method, body, q) => api(r, { method, body, q });
const loadL = async () => { L = await api('lookups'); if (!YEAR) YEAR = L.current_year; };

// ---------- composants ----------
const badge = s => s === 'no_data' ? '<span class="bd no_data">—</span>' : `<span class="bd ${esc(s)}">${esc(tr(s))}</span>`;
const init = n => esc(String(n || '?').trim()[0] || '?').toUpperCase();
const avatar = (n, c = '') => `<span class="av ${c}">${init(n)}</span>`;
const trend = d => d == null ? '' : `<span class="trend ${d >= 0 ? 'up' : 'down'}">${d >= 0 ? '▲' : '▼'} ${Math.abs(d)}</span>`;
const btn = (act, id, label, cls = 'mini') => `<button class="${cls}" data-act="${act}" data-id="${esc(id)}">${esc(t(label))}</button>`;
function modal(title, html, wide) {
  const m = document.createElement('div'); m.className = 'modal';
  m.innerHTML = `<div class="box" ${wide ? 'style="width:min(820px,100%)"' : ''}><div class="mh"><b>${esc(title)}</b><button class="x" data-close>×</button></div>${html}</div>`;
  m.addEventListener('click', e => { if (e.target === m || e.target.closest('[data-close]')) m.remove(); });
  document.body.appendChild(m); return m;
}
function field(f, v) {
  const val = v[f.k] ?? '', lab = `<label class="${f.type === 'textarea' ? 'full' : ''}"><span>${esc(t(f.l))}${f.req ? ' *' : ''}</span>`;
  if (f.type === 'select') return `${lab}<select name="${f.k}">${f.opts.map(o => `<option value="${esc(o[0])}" ${String(o[0]) === String(val) ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select></label>`;
  if (f.type === 'textarea') return `${lab}<textarea name="${f.k}" rows="3">${esc(val)}</textarea></label>`;
  return `${lab}<input name="${f.k}" type="${f.type || 'text'}" value="${esc(val)}" ${f.req ? 'required' : ''}></label>`;
}
function formModal(title, fields, vals, save) {
  const m = modal(t(title), `<form class="fg">${fields.map(f => field(f, vals)).join('')}<div class="mf full"><button type="button" class="btn ghost" data-close>${t('cancel')}</button><button class="btn">${t('save')}</button></div></form>`);
  $('form', m).onsubmit = async e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); try { await save(d); m.remove(); toast(t('saved')); await loadL(); route(); } catch (x) { } };
}
function table(cols, rows, href) {
  return `<div class="tw"><table><thead><tr>${cols.map(c => `<th>${c.h ? esc(tr(c.h)) : ''}</th>`).join('')}</tr></thead><tbody>${rows.length ? rows.map(r => `<tr ${href ? `class="lnk" data-href="${esc(href(r))}"` : ''}>${cols.map(c => `<td>${c.f(r)}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${cols.length}" class="empty">${t('no_data')}</td></tr>`}</tbody></table></div>`;
}
const bars = items => items.length ? items.map(i => `<div class="bar"><span>${esc(i.l)}</span><div class="bt"><i style="width:${Math.max(2, Math.min(100, i.p))}%;background:${i.c || 'var(--p)'}"></i></div><b>${esc(i.v)}</b></div>`).join('') : `<p class="muted">${t('no_data')}</p>`;
function lineChart(labels, series) {
  const W = 640, H = 230, P = 34, max = Math.max(100, ...series.flatMap(s => s.data.filter(v => v != null)));
  const x = i => P + (W - 2 * P) * (labels.length < 2 ? .5 : i / (labels.length - 1)), y = v => H - P - (H - 2 * P) * v / max; let g = '';
  for (let i = 0; i <= 4; i++) { const v = max * i / 4; g += `<line x1="${P}" x2="${W - P}" y1="${y(v)}" y2="${y(v)}" stroke="#f0d9de"/><text x="${P - 6}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="#7a6a6e">${Math.round(v)}</text>`; }
  g += labels.map((l, i) => `<text x="${x(i)}" y="${H - 8}" text-anchor="middle" font-size="11" fill="#7a6a6e">${esc(l)}</text>`).join('');
  series.forEach(s => { g += `<polyline points="${s.data.map((v, i) => `${x(i)},${y(v)}`).join(' ')}" fill="none" stroke="${s.color}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>` + s.data.map((v, i) => `<circle cx="${x(i)}" cy="${y(v)}" r="4.5" fill="#fff" stroke="${s.color}" stroke-width="2"><title>${v}</title></circle>`).join(''); });
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" dir="ltr">${g}</svg>`;
}
function colChart(items) {
  const W = 440, H = 230, P = 34, bw = Math.min(56, (W - 2 * P) / Math.max(1, items.length) - 16); let g = '';
  for (let i = 0; i <= 4; i++) { const y = H - P - (H - 2 * P) * i / 4; g += `<line x1="${P}" x2="${W - 8}" y1="${y}" y2="${y}" stroke="#f0d9de"/><text x="${P - 5}" y="${y + 4}" text-anchor="end" font-size="10" fill="#7a6a6e">${i * 25}%</text>`; }
  items.forEach((it, i) => { const cx = P + (W - P - 8) * (i + .5) / items.length, h = (H - 2 * P) * (it.v || 0) / 100; g += `<rect x="${cx - bw / 2}" y="${H - P - h}" width="${bw}" height="${h}" rx="6" fill="#8B1A2F"/><text x="${cx}" y="${H - P - h - 6}" text-anchor="middle" font-size="12" font-weight="700">${it.v == null ? '—' : it.v + '%'}</text><text x="${cx}" y="${H - 10}" text-anchor="middle" font-size="11" fill="#7a6a6e">${esc(it.l)}</text>`; });
  return `<svg viewBox="0 0 ${W} ${H}" class="col-chart" dir="ltr">${g}</svg>`;
}
function donut(items) {
  const tot = items.reduce((a, i) => a + i.v, 0), C = 2 * Math.PI * 40; let off = 0;
  const arcs = items.filter(i => i.v).map(i => { const len = C * i.v / tot, s = `<circle cx="50" cy="50" r="40" fill="none" stroke="${i.c}" stroke-width="16" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}"/>`; off += len; return s; }).join('');
  return `<svg viewBox="0 0 100 100" class="donut"><g transform="rotate(-90 50 50)"><circle cx="50" cy="50" r="40" fill="none" stroke="#f3e6e9" stroke-width="16"/>${arcs}</g><text x="50" y="56" text-anchor="middle" font-size="18" font-weight="700" fill="#2b1b1f">${tot}</text></svg>`;
}
const legend = items => `<div class="lg">${items.map(i => `<span><i style="background:${i.c}"></i>${esc(i.l)} <b>${i.v}</b></span>`).join('')}</div>`;
const heat = v => v == null ? '#f3eef0' : v < 50 ? '#f7c3ca' : v < 70 ? '#fbe2a8' : v < 85 ? '#cfeed8' : '#8fdcc0';
const heatLegend = () => `<div class="hl"><span><i style="background:#f7c3ca"></i>&lt;50</span><span><i style="background:#fbe2a8"></i>50–69</span><span><i style="background:#cfeed8"></i>70–84</span><span><i style="background:#8fdcc0"></i>85+</span></div>`;
const insText = i => i.type === 'difficulty' ? fill(t('ins_difficulty'), { n: i.count, s: tr(i.skill), c: i.class }) : i.type === 'support' ? fill(t('ins_support'), { s: i.student, v: i.avg }) : fill(t('ins_improve'), { s: i.student, v: i.delta });
const insIcon = i => ({ difficulty: '⚠️', support: '🆘', improvement: '📈' }[i.type]);
const insList = l => l.length ? l.map(i => `<div class="ins"><span class="ii">${insIcon(i)}</span><div>${esc(insText(i))}${i.students ? `<small>${esc(i.students.join(', '))}</small>` : ''}</div></div>`).join('') : `<p class="muted">${t('no_data')}</p>`;
const optsClasses = (blank) => [...(blank ? [['', t('all')]] : []), ...L.classes.map(c => [c.id, c.nom])];
const clsO = () => CLS.map(c => [c, tr(c)]);

// ---------- formulaires ----------
const studentForm = (r = {}) => formModal(r.id ? 'edit' : 'add_student', [
  { k: 'prenom', l: 'first_name', req: 1 }, { k: 'nom', l: 'last_name', req: 1 }, { k: 'date_naissance', l: 'birth_date', type: 'date' },
  { k: 'sexe', l: 'sex', type: 'select', opts: [['', '—'], ['F', t('sex_f')], ['M', t('sex_m')]] }, { k: 'classe_id', l: 'class', type: 'select', opts: optsClasses() },
  { k: 'annee_scolaire', l: 'year', type: 'text', req: 1 }], { annee_scolaire: L.current_year, ...r }, d => send('students', r.id ? 'PUT' : 'POST', d, r.id ? { id: r.id } : {}));
const resultForm = (eleve, r = {}) => formModal(r.id ? 'edit' : 'add_result', [
  { k: 'matiere', l: 'skill', type: 'select', opts: [...SK, 'math', 'science'].map(s => [s, tr(s)]) }, { k: 'note', l: 'score', type: 'number', req: 1 }, { k: 'commentaire', l: 'comment', type: 'textarea' },
], { matiere: 'grammar', ...r }, d => send('evaluations', r.id ? 'PUT' : 'POST', { ...d, eleve_id: eleve }, r.id ? { id: r.id } : {}));
const pwdForm = () => formModal('change_password', [{ k: 'old', l: 'current_password', type: 'password', req: 1 }, { k: 'new', l: 'new_password', type: 'password', req: 1 }], {}, d => send('settings', 'POST', d, { a: 'password' }));
const gradeForm = (xid, row) => formModal('grade', [{ k: 'note', l: 'score', type: 'number', req: 1 }, { k: 'commentaire', l: 'comment', type: 'textarea' }], { note: row.note ?? '', commentaire: row.commentaire ?? '' }, d => send('exercises', 'POST', { ...d, eleve_id: row.eleve_id }, { id: xid, a: 'grade' }));
const modifyForm = s => formModal('modify', [{ k: 'titre', l: 'title', req: 1 }, { k: 'description', l: 'instructions', type: 'textarea' }], s, d => send('ai', 'POST', d, { id: s.id, a: 'modify' }));
const classifyForm = s => formModal('review_class', [{ k: 'etiquette', l: 'classification', type: 'select', opts: clsO() }, { k: 'motif', l: 'reason', type: 'textarea' }], { etiquette: s.cls }, d => send('ai', 'POST', { ...d, eleve_id: s.id }, { a: 'classify' }));

function exerciseModal(x = null, qs = []) {
  const v = { competence: 'grammar', type: 'mcq', difficulte: 'medium', statut: 'brouillon', ...(x || {}) }, rows = qs.length ? qs : [{ enonce: '', choix: [], reponse: '', points: 1 }];
  const qr = q => `<div class="qrow"><textarea name="enonce" placeholder="${esc(t('question'))}">${esc(q.enonce)}</textarea><input name="choix" placeholder="${esc(t('choices_hint'))}" value="${esc((q.choix || []).join(', '))}"><input name="reponse" placeholder="${esc(t('answer'))}" value="${esc(q.reponse)}"><input name="points" type="number" min="1" value="${q.points || 1}"><button type="button" class="mini" data-rm>×</button></div>`;
  const sel = (k, l, opts) => `<label><span>${t(l)}</span><select name="${k}">${opts.map(o => `<option value="${esc(o[0])}" ${String(o[0]) === String(v[k] ?? '') ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select></label>`;
  const m = modal(t(x ? 'edit' : 'create_exercise'), `<form class="fg" id="xf"><label class="full"><span>${t('title')} *</span><input name="titre" required value="${esc(v.titre || '')}"></label>
    ${sel('competence', 'skill', SK.map(s => [s, tr(s)]))}${sel('type', 'ex_type', ['mcq', 'tf', 'fill', 'matching', 'writing', 'reading', 'listening'].map(s => [s, t('xt_' + s)]))}
    ${sel('classe_id', 'class', [['', '—'], ...optsClasses()])}${sel('difficulte', 'difficulty', ['easy', 'medium', 'hard'].map(s => [s, t('df_' + s)]))}
    <label><span>${t('deadline')}</span><input name="date_limite" type="date" value="${esc(fmt(v.date_limite) === '—' ? '' : fmt(v.date_limite))}"></label>${sel('statut', 'status', [['brouillon', tr('brouillon')], ['publie', tr('publie')]])}
    <label class="full"><span>${t('instructions')}</span><textarea name="consignes" rows="2">${esc(v.consignes || '')}</textarea></label>
    <div class="full"><b>${t('questions')}</b><div id="qs" style="margin-top:8px">${rows.map(qr).join('')}</div><button type="button" class="btn ghost sm" id="addq">＋ ${t('add_question')}</button></div>
    <div class="mf full"><button type="button" class="btn ghost" data-close>${t('cancel')}</button><button class="btn">${t('save')}</button></div></form>`, true);
  $('#addq', m).onclick = () => $('#qs', m).insertAdjacentHTML('beforeend', qr({ enonce: '', choix: [], reponse: '', points: 1 }));
  m.addEventListener('click', e => { if (e.target.dataset.rm !== undefined) e.target.closest('.qrow').remove(); });
  $('#xf', m).onsubmit = async e => {
    e.preventDefault(); const d = Object.fromEntries(new FormData(e.target));
    d.questions = $$('.qrow', m).map(r => ({ enonce: $('[name=enonce]', r).value, choix: d.type === 'tf' ? ['True', 'False'] : $('[name=choix]', r).value.split(',').map(s => s.trim()).filter(Boolean), reponse: $('[name=reponse]', r).value, points: $('[name=points]', r).value }));
    try { await send('exercises', x ? 'PUT' : 'POST', d, x ? { id: x.id } : {}); m.remove(); toast(t('saved')); route(); } catch (err) { }
  };
}
async function assignModal(x) {
  const stu = await api('students'), m = modal(t('assign'), `<form class="fg" id="af"><label><span>${t('target')}</span><select name="cible"><option value="classe">${t('t_classe')}</option><option value="groupe">${t('t_group')}</option><option value="eleve">${t('t_student')}</option></select></label>
    <label><span>${t('class')}</span><select name="classe_id">${optsClasses().map(o => `<option value="${o[0]}" ${o[0] == x.classe_id ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select></label>
    <div class="full" id="sl" style="max-height:200px;overflow:auto;display:none">${stu.map(s => `<label class="ck"><input type="checkbox" name="eleve_ids" value="${s.id}">${esc(s.prenom + ' ' + s.nom)} <small>${esc(s.classe)}</small></label>`).join('')}</div>
    <div class="mf full"><button type="button" class="btn ghost" data-close>${t('cancel')}</button><button class="btn">${t('assign')}</button></div></form>`);
  $('[name=cible]', m).onchange = e => { $('#sl', m).style.display = e.target.value === 'classe' ? 'none' : 'block'; };
  $('#af', m).onsubmit = async e => { e.preventDefault(); const fd = new FormData(e.target); try { const r = await send('exercises', 'POST', { cible: fd.get('cible'), classe_id: fd.get('classe_id'), eleve_ids: fd.getAll('eleve_ids') }, { id: x.id, a: 'assign' }); m.remove(); toast(t('assigned') + ': ' + r.assigned); route(); } catch (err) { } };
}

// ---------- vues ----------
async function dashboard(el) {
  const d = await api('dashboard'), s = d.stats, today = new Date().toLocaleDateString(LANG === 'ar' ? 'ar-DZ' : LANG, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  const dist = [{ l: t('excellent_progress'), v: d.dist.excellent_progress, c: CC.excellent_progress }, { l: t('good_progress'), v: d.dist.good_progress, c: CC.good_progress }, { l: t('needs_help'), v: d.dist.needs_support + d.dist.individual_followup, c: CC.needs_support }];
  const cards = [['👥', 'my_classes', s.classes, '#/classes'], ['🎓', 'total_students', s.students, '#/students'], ['📈', 'avg_performance', s.avg == null ? '—' : s.avg + '%', '#/progress'], ['⚠️', 'students_risk', s.at_risk, '#/ai'], ['📝', 'pending_reviews', s.pending, '#/exercises']];
  el.innerHTML = `<div class="ph"><div class="welcome"><h1>${t('welcome')}, ${esc(ME.nom)} 👋</h1><p>${t('welcome_sub')}</p></div><span class="date-pill">📅 ${esc(today)}</span></div>
  <div class="grid5">${cards.map(c => `<a class="stat t" href="${c[3]}"><span class="ic">${c[0]}</span><div><b>${c[2]}</b><small>${t(c[1])}</small></div></a>`).join('')}</div>
  <div class="grid3"><div class="card"><div class="ch"><h3>${t('class_overview')}</h3><a href="#/classes">${t('view_details')} →</a></div>${colChart(d.class_overview.map(c => ({ l: c.nom.split(' ')[0], v: c.avg })))}</div>
  <div class="card"><div class="ch"><h3>${t('student_performance')}</h3></div><div class="dn">${donut(dist)}${legend(dist)}</div></div>
  <div class="card"><div class="ch"><h3>🤖 ${t('n_ai')}</h3></div>${insList(d.insights)}<a class="btn wide" href="#/ai" style="margin-top:10px">${t('view_suggestions')} →</a></div></div>
  <div class="grid3"><div class="card"><h3>${t('recent_activity')}</h3>${d.activity.length ? `<ul class="act">${d.activity.map(a => `<li><span class="dot"></span><div>${a.k === 'submission' ? fill(t('nt_submission'), { a: a.a, b: a.b }) : esc(nice(a.a)) + ' <span class="muted">' + esc(a.b || '') + '</span>'}<small>${fmtT(a.dt)}</small></div></li>`).join('')}</ul>` : `<p class="muted">${t('no_data')}</p>`}</div>
  <div class="card"><div class="ch"><h3>${t('my_classes')}</h3><a href="#/classes">${t('manage')} →</a></div>${d.class_overview.map(c => `<a class="li" href="#/classes/${c.id}"><span><b>${esc(c.nom)}</b> <small>${esc(tr(c.cycle))} ${c.niveau}</small></span><small>${c.nb} ${t('students').toLowerCase()}</small><span style="color:${sc(c.avg)};font-weight:700">${c.avg == null ? '—' : c.avg + '%'}</span></a>`).join('') || `<p class="muted">${t('no_data')}</p>`}</div>
  <div class="card"><h3>${t('quick_actions')}</h3><div class="qa"><button class="btn" data-act="new-ex">＋ ${t('create_exercise')}</button><a class="btn ghost" href="#/reports">📊 ${t('n_reports')}</a><a class="btn ghost" href="#/progress">📈 ${t('n_progress')}</a><a class="btn ghost" href="#/scan">📷 ${t('n_scan')}</a><a class="btn ghost" href="#/ai">🤖 ${t('consult_ai')}</a></div></div></div>`;
}

async function classesV(el) {
  const l = await api('classes');
  el.innerHTML = `<div class="ph"><h2>${t('n_classes')}</h2></div><div class="cards">${l.map(c => `<a class="sc" href="#/classes/${c.id}"><div class="top2">${avatar(c.nom, 'lg')}<div><b>${esc(c.nom)}</b><small>${esc(tr(c.cycle))} ${c.niveau}</small></div></div><div class="bt"><i style="width:${c.avg || 0}%;background:${sc(c.avg)}"></i></div><div class="ft"><span>${c.nb} ${t('students').toLowerCase()}</span><b style="color:${sc(c.avg)}">${c.avg == null ? '—' : c.avg + '%'}</b></div>${c.at_risk ? `<span class="bd needs_support">⚠ ${c.at_risk} ${t('students_risk').toLowerCase()}</span>` : ''}</a>`).join('') || `<p class="muted">${t('no_data')}</p>`}</div>`;
}
let SORT = 'name';
async function classDetail(el, id) {
  const d = await api('classes', { q: { id, sort: SORT } }), c = d.class;
  el.innerHTML = `<div class="ph"><h2><a href="#/classes" class="back">‹</a> ${esc(c.nom)} <small>${esc(c.ecole)} · ${esc(tr(c.cycle))} ${c.niveau}</small></h2><div class="pa"><span class="ring">${d.avg == null ? '—' : d.avg + '%'}</span><a class="btn ghost" href="#/reports?classe=${c.id}">📊 ${t('n_reports')}</a><a class="btn ghost" href="#/cards/${c.id}">🪪 ${t('student_cards')}</a><button class="btn" data-act="new-ex" data-id="${c.id}">＋ ${t('create_exercise')}</button></div></div>
  <div class="grid2"><div class="card"><h3>${t('skills_acquired')}</h3><div class="tags">${d.acquired.map(s => `<span class="tag">${esc(tr(s))} · ${d.skills[s]}%</span>`).join('') || `<span class="muted">${t('no_data')}</span>`}</div>
  <h3 class="sp">${t('collective_difficulties')}</h3><div class="tags">${d.difficulties.map(s => `<span class="tag bad">${esc(tr(s))} · ${d.skills[s]}%</span>`).join('') || `<span class="muted">${t('no_difficulty')}</span>`}</div></div>
  <div class="card"><h3>${t('students_risk')}</h3>${d.at_risk.length ? d.at_risk.map(s => `<a class="li" href="#/students/${s.id}"><span class="nm">${avatar(s.prenom, 'sm')}${esc(s.prenom + ' ' + s.nom)}</span>${badge(s.cls)}</a>`).join('') : `<p class="muted">${t('no_data')}</p>`}</div></div>
  <div class="card"><div class="ch"><h3>${t('students')} (${d.students.length})</h3><label style="width:auto"><select id="so"><option value="name" ${SORT === 'name' ? 'selected' : ''}>${t('sort_name')}</option><option value="score" ${SORT === 'score' ? 'selected' : ''}>${t('sort_score')}</option><option value="progress" ${SORT === 'progress' ? 'selected' : ''}>${t('sort_progress')}</option></select></label></div>
  ${table([{ h: 'name', f: s => `<span class="nm">${avatar(s.prenom, 'sm')}${esc(s.prenom + ' ' + s.nom)}</span>` }, { h: 'average', f: s => `<b style="color:${sc(s.avg)}">${s.avg == null ? '—' : s.avg + '%'}</b>` }, { h: 'trend', f: s => trend(s.n >= 4 ? s.delta : null) }, { h: 'classification', f: s => badge(s.cls) }], d.students, s => `#/students/${s.id}`)}</div>
  <div class="card"><h3>${t('heatmap')}</h3><div class="tw"><table class="hm"><thead><tr><th></th>${SK.map(k => `<th>${esc(tr(k))}</th>`).join('')}</tr></thead><tbody>${d.students.map(s => `<tr><td class="nm2">${esc(s.prenom + ' ' + s.nom)}</td>${SK.map(k => `<td style="background:${heat(s.skills[k])}">${s.skills[k] ?? '—'}</td>`).join('')}</tr>`).join('')}<tr><td class="nm2"><b>${t('class_avg')}</b></td>${SK.map(k => `<td style="background:${heat(d.skills[k])}">${d.skills[k] ?? '—'}</td>`).join('')}</tr></tbody></table></div>${heatLegend()}</div>
  <div class="card"><h3>${t('exercises_sent')}</h3>${table([{ h: 'title', f: x => `<b>${esc(x.titre)}</b>` }, { h: 'skill', f: x => esc(tr(x.competence)) }, { h: 'ex_type', f: x => `<span class="tp ${x.type}">${esc(t('xt_' + x.type))}</span>` }, { h: 'deadline', f: x => fmt(x.date_limite) }, { h: 'submitted', f: x => `${x.rendus}/${x.assignes}` }, { h: 'status', f: x => badge(x.statut) }], d.exercises, x => `#/exercises/${x.id}`)}</div>`;
  $('#so', el).onchange = e => { SORT = e.target.value; classDetail(el, id); };
}

async function studentsV(el) {
  const st = { q: '', classe: '', cls: '' };
  el.innerHTML = `<div class="ph"><h2>${t('n_students')}</h2><button class="btn" data-act="add-student">＋ ${t('add_student')}</button></div><div class="card"><div class="filters"><input data-f="q" type="search" placeholder="${esc(t('search'))}"><select data-f="classe">${optsClasses(1).map(o => `<option value="${o[0]}">${esc(o[1])}</option>`).join('')}</select><select data-f="cls"><option value="">${t('classification')}: ${t('all')}</option>${clsO().map(o => `<option value="${o[0]}">${esc(o[1])}</option>`).join('')}</select></div><div id="lst"></div></div>`;
  const load = async () => {
    const l = await api('students', { q: st }); ROWS.students = Object.fromEntries(l.map(s => [s.id, s]));
    $('#lst', el).innerHTML = `<div class="cards">${l.map(s => `<div class="sc" data-href="#/students/${s.id}"><div class="top2">${avatar(s.prenom, 'lg')}<div><b>${esc(s.prenom + ' ' + s.nom)}</b><small>${esc(s.classe)} · ${esc(tr(s.cycle))} ${s.niveau}</small><small>${esc(s.code_lumetra)}</small></div></div><div class="ft"><b style="color:${sc(s.avg)}">${s.avg == null ? '—' : s.avg + '%'} ${trend(s.n >= 4 ? s.delta : null)}</b>${badge(s.cls)}</div><div class="btns">${btn('view-student', s.id, 'view')}${btn('edit-student', s.id, 'edit')}${btn('arch-student', s.id, 'archive_btn')}</div></div>`).join('') || `<p class="muted">${t('no_data')}</p>`}</div>`;
  };
  let tm; $$('[data-f]', el).forEach(i => i.addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(() => { st[i.dataset.f] = i.value; load(); }, 250); }));
  await load();
}

async function studentDetail(el, id) {
  const d = await api('students', { q: { id } }), s = d.student; ROWS.students = { [s.id]: s };
  const yrs = d.history.filter(h => h.avg != null);
  el.innerHTML = `<div class="ph"><h2><a href="#/students" class="back">‹</a> ${esc(s.prenom + ' ' + s.nom)} ${badge(s.cls)}</h2><div class="pa"><button class="btn ghost" onclick="window.print()">🖨 ${t('print')}</button><button class="btn ghost" data-act="save-report" data-id="${s.id}">💾 ${t('save_report')}</button><a class="btn ghost" href="#/reports?type=student&eleve=${s.id}">📊 ${t('n_reports')}</a><a class="btn ghost" href="#/card/${s.id}">🪪 ${t('student_card')}</a>${btn('edit-student', s.id, 'edit', 'btn ghost')}</div></div>
  <p class="notice">🔒 ${t('privacy_note')}</p>
  <div class="grid2"><div class="card"><h3>A. ${t('personal_info')}</h3><dl class="kv"><dt>${t('name')}</dt><dd>${esc(s.prenom + ' ' + s.nom)}</dd><dt>${t('code')}</dt><dd>${esc(s.code_lumetra)}</dd><dt>${t('level')}</dt><dd>${esc(tr(s.cycle))} ${s.niveau}</dd><dt>${t('class')}</dt><dd>${esc(s.classe)}</dd><dt>${t('school')}</dt><dd>${esc(s.ecole)}</dd><dt>${t('year')}</dt><dd>${esc(s.annee_scolaire)}</dd><dt>${t('file_created')}</dt><dd>${fmt(s.cree_le)}</dd></dl></div>
  <div class="card"><h3>B. ${t('academic_overview')}</h3><div class="dn"><div class="ring" style="font-size:40px;color:${sc(s.avg)}">${s.avg == null ? '—' : s.avg + '%'}</div><div>${badge(s.cls)}${s.manual ? `<small>✎ ${esc(s.override.nom)} · ${fmt(s.override.cree_le)}</small>` : ''}<small>${t('evidence')}: ${s.n} ${t('evaluations').toLowerCase()} · ${t('trend')} ${s.delta >= 0 ? '+' : ''}${s.delta} · ${t('low_recent')}: ${s.low5}/5</small></div></div></div></div>
  <div class="grid2"><div class="card"><div class="ch"><h3>C. ${t('subject_perf')}</h3><button class="btn sm" data-act="add-result" data-id="${s.id}">＋ ${t('add_result')}</button></div>${bars(SK.filter(k => d.skills[k] != null).map(k => ({ l: tr(k), v: d.skills[k] + '%', p: d.skills[k], c: sc(d.skills[k]) })))}</div>
  <div class="card"><h3>E. ${t('strengths_weaknesses')}</h3><b>${t('strengths')}</b><div class="tags" style="margin:6px 0 12px">${d.strong.map(k => `<span class="tag">${esc(tr(k))}</span>`).join('') || `<span class="muted">—</span>`}</div><b>${t('mastered')}</b><div class="tags" style="margin:6px 0 12px">${d.mastered.map(k => `<span class="tag">✔ ${esc(tr(k))}</span>`).join('') || `<span class="muted">—</span>`}</div><b>${t('to_develop')}</b><div class="tags" style="margin-top:6px">${d.weak.map(k => `<span class="tag bad">${esc(tr(k))} · ${d.skills[k]}%</span>`).join('') || `<span class="muted">${t('no_difficulty')}</span>`}</div></div></div>
  <div class="card"><h3>D. ${t('learning_history')}</h3>${yrs.length > 1 ? lineChart(yrs.map(h => h.annee), [{ data: yrs.map(h => h.avg), color: '#8B1A2F' }]) : ''}<div class="hist" style="margin-top:14px">${d.history.map(h => `<div class="hy"><b>${esc(h.annee)}</b> ${h.niveau ? `· ${esc(tr(h.cycle))} ${h.niveau}` : ''} <span class="muted">${esc(h.ecole || '')} ${h.classe ? '· ' + esc(h.classe) : ''}</span> <b style="color:${sc(h.avg)};float:inline-end">${h.avg == null ? '—' : h.avg + '%'}</b>
    ${bars(SK.filter(k => h.skills[k] != null).map(k => ({ l: tr(k), v: h.skills[k] + '%', p: h.skills[k], c: sc(h.skills[k]) })))}<div class="tags">${h.weak.map(k => `<span class="tag bad">${esc(tr(k))}</span>`).join('')}${h.strong.map(k => `<span class="tag">${esc(tr(k))}</span>`).join('')}</div></div>`).join('') || `<p class="muted">${t('no_data')}</p>`}</div></div>
  <div class="grid2"><div class="card"><h3>F. ${t('teacher_notes')}</h3><form id="nf"><textarea name="texte" rows="2" placeholder="${esc(t('write_note'))}" required></textarea><label class="ck"><input type="checkbox" name="recommandation"> ${t('is_recommendation')}</label><label class="ck"><input type="checkbox" name="partage"> ${t('share_student')}</label><button class="btn sm">＋ ${t('add')}</button></form><div style="margin-top:12px">${d.notes.map(n => `<div class="note ${n.recommandation == 1 ? 'rec' : ''}">${esc(n.texte)}<small>${esc(n.auteur)} · ${fmtT(n.cree_le)}${n.recommandation == 1 ? ' · ★ ' + t('recommendation') : ''}${n.partage == 1 ? ' · 👁 ' + t('shared_with_student') : ''}</small></div>`).join('') || `<p class="muted">${t('no_data')}</p>`}</div></div>
  <div class="card"><h3>${t('ai_suggestions')}</h3>${d.suggestions.map(x => `<div class="li"><span>${esc(x.titre)}<small>${esc(tr(x.type))} · ${fmt(x.cree_le)}</small></span>${badge(x.statut)}</div>`).join('') || `<p class="muted">${t('no_data')}</p>`}<h3 class="sp">${t('saved_reports')}</h3>${d.reports.map(r => `<a class="li" href="#/reports?saved=${r.id}"><span>📄 ${esc(r.titre)}</span><small>${fmt(r.cree_le)}</small></a>`).join('') || `<p class="muted">${t('no_data')}</p>`}</div></div>
  <div class="card"><h3>G. ${t('learning_activities')}</h3>${table([{ h: 'title', f: x => `<b>${esc(x.titre)}</b>` }, { h: 'skill', f: x => esc(tr(x.competence)) }, { h: 'deadline', f: x => fmt(x.date_limite) }, { h: 'status', f: x => badge(x.statut) }, { h: 'score', f: x => x.note ?? '—' }, { h: 'time', f: x => x.temps_sec ? Math.round(x.temps_sec / 60) + ' min' : '—' }], d.exercises, x => `#/exercises/${x.id}`)}
  <h3 class="sp">${t('results')}</h3>${table([{ h: 'date', f: r => fmt(r.cree_le) }, { h: 'skill', f: r => esc(tr(r.matiere)) }, { h: 'score', f: r => `<b style="color:${sc(+r.note)}">${r.note}</b>` }, { h: 'comment', f: r => esc(r.commentaire || '') }, { h: 'teacher', f: r => esc(r.enseignant) }, { h: '', f: r => r.enseignant === ME.nom ? btn('edit-result', r.id, 'edit') : '' }], d.results)}</div>`;
  ROWS.results = Object.fromEntries(d.results.map(r => [r.id, r])); ROWS.cur = s.id;
  $('#nf', el).onsubmit = async e => { e.preventDefault(); const fd = new FormData(e.target); await send('students', 'POST', { texte: fd.get('texte'), recommandation: fd.get('recommandation') ? 1 : 0, partage: fd.get('partage') ? 1 : 0 }, { id, a: 'note' }); toast(t('saved')); route(); };
}

async function progressV(el) {
  const st = { classe: L.classes[0]?.id || '', eleve: '' }, stu = await api('students');
  el.innerHTML = `<div class="ph"><h2>${t('n_progress')}</h2></div><div class="card"><div class="filters"><select data-f="classe">${optsClasses(1).map(o => `<option value="${o[0]}" ${o[0] == st.classe ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select><select data-f="eleve"><option value="">${t('student')}: ${t('all')}</option>${stu.map(s => `<option value="${s.id}">${esc(s.prenom + ' ' + s.nom)}</option>`).join('')}</select></div><div id="pb"></div></div>`;
  const load = async () => {
    const d = await api('progress', { q: st }), ks = Object.keys(d.skills);
    $('#pb', el).innerHTML = `<div class="grid2"><div><h3>${t('score_evolution')}</h3>${d.series.length ? lineChart(d.months, [{ data: d.series, color: '#8B1A2F' }]) : `<p class="muted">${t('no_data')}</p>`}</div>
    <div><h3>${t('compare_prev')}</h3><dl class="kv"><dt>${esc(YEAR)}</dt><dd>${d.avg ?? '—'}%</dd><dt>${esc(d.prev_year)}</dt><dd>${d.prev_avg ?? '—'}%</dd></dl><h3 class="sp">${t('improved_skills')}</h3><div class="tags">${d.improved.map(k => `<span class="tag">▲ ${esc(tr(k))} +${d.skills[k].delta}</span>`).join('') || `<span class="muted">—</span>`}</div><h3 class="sp">${t('weak_skills')}</h3><div class="tags">${d.weak.map(k => `<span class="tag bad">${esc(tr(k))} · ${d.skills[k].current}%</span>`).join('') || `<span class="muted">${t('no_difficulty')}</span>`}</div></div></div>
    <h3 class="sp">${t('start_vs_now')}</h3>${table([{ h: 'skill', f: k => `<b>${esc(tr(k))}</b>` }, { h: 'start', f: k => d.skills[k].start == null ? '—' : d.skills[k].start + '%' }, { h: 'current', f: k => `<b style="color:${sc(d.skills[k].current)}">${d.skills[k].current}%</b>` }, { h: 'change', f: k => trend(d.skills[k].delta) }, { h: 'evaluations', f: k => d.skills[k].n }], ks)}<p class="muted">${t('progress_note')}</p>`;
  };
  $$('[data-f]', el).forEach(i => i.onchange = () => { st[i.dataset.f] = i.value; load(); }); await load();
}

let EXF = '';
async function exercisesV(el) {
  const l = await api('exercises'), shown = l.filter(x => !EXF || x.statut === EXF); ROWS.ex = Object.fromEntries(l.map(x => [x.id, x]));
  el.innerHTML = `<div class="ph"><h2>${t('n_exercises')}</h2><button class="btn" data-act="new-ex">＋ ${t('create_exercise')}</button></div><div class="tabs">${[['', t('all')], ['publie', tr('publie')], ['brouillon', tr('brouillon')]].map(o => `<button class="chip ${EXF === o[0] ? 'on' : ''}" data-ef="${o[0]}">${esc(o[1])}</button>`).join('')}</div>
  <div class="cards">${shown.map(x => `<div class="exc"><div class="ch"><h4>${esc(x.titre)}</h4>${badge(x.statut)}</div><div><span class="tp ${x.type}">${esc(t('xt_' + x.type))}</span> <span class="tag">${esc(tr(x.competence))}</span> ${x.remedial == 1 ? `<span class="tag bad">${t('remedial')}</span>` : ''}<small>${esc(x.classe || '—')} · ${t('deadline')}: ${fmt(x.date_limite)} · ${t('df_' + x.difficulte)}</small></div>
    <div class="st"><div><small>${t('assigned_n')}</small><b>${x.assignes}</b></div><div><small>${t('submitted')}</small><b>${x.rendus}</b></div><div><small>${t('to_grade')}</small><b>${x.a_corriger}</b></div></div>
    <div class="btns"><a class="btn sm" href="#/exercises/${x.id}">${t('results')}</a>${btn('assign-ex', x.id, 'assign')}${btn('edit-ex', x.id, 'edit')}${btn('pub-ex', x.id, x.statut === 'publie' ? 'unpublish' : 'publish')}${btn('del-ex', x.id, 'delete')}</div></div>`).join('') || `<p class="muted">${t('no_data')}</p>`}</div>`;
  el.onclick = e => { const c = e.target.closest('[data-ef]'); if (c) { EXF = c.dataset.ef; exercisesV(el); } };
}
async function exerciseDetail(el, id) {
  const d = await api('exercises', { q: { id } }), x = d.exercise; ROWS.exd = d;
  el.innerHTML = `<div class="ph"><h2><a href="#/exercises" class="back">‹</a> ${esc(x.titre)} ${badge(x.statut)}</h2><div class="pa">${btn('assign-ex', x.id, 'assign', 'btn')}${btn('edit-ex', x.id, 'edit', 'btn ghost')}</div></div>
  <div class="grid4"><div class="stat"><b>${d.completed}</b><small>${t('completed')}</small></div><div class="stat"><b>${d.not_completed}</b><small>${t('not_completed')}</small></div><div class="stat"><b>${d.avg_time == null ? '—' : Math.round(d.avg_time / 60) + ' min'}</b><small>${t('avg_time')}</small></div><div class="stat"><b>${esc(x.classe || '—')}</b><small>${t('class')} · ${t('deadline')} ${fmt(x.date_limite)}</small></div></div>
  <p class="muted">${esc(x.consignes || '')}</p>
  <div class="grid2"><div class="card"><h3>${t('questions')}</h3>${d.questions.map((q, i) => `<div class="li" style="display:block"><b>${i + 1}.</b> ${esc(q.enonce)}${q.choix.length ? `<small>${esc(q.choix.join(' · '))}</small>` : ''}${q.pct != null ? `<div class="bar" style="grid-template-columns:80px 1fr 90px"><span>${t('correct')}</span><div class="bt"><i style="width:${q.pct}%;background:${sc(q.pct)}"></i></div><b>${q.pct}% ${q.pct < 50 ? '⚠ ' + t('difficult') : ''}</b></div>` : ''}</div>`).join('') || `<p class="muted">${t('no_data')}</p>`}</div>
  <div class="card"><h3>${t('results')}</h3>${table([{ h: 'student', f: r => `<a href="#/students/${r.eleve_id}">${esc(r.prenom + ' ' + r.nom)}</a>` }, { h: 'status', f: r => badge(r.statut) }, { h: 'score', f: r => r.note ?? '—' }, { h: 'time', f: r => r.temps_sec ? Math.round(r.temps_sec / 60) + ' min' : '—' }, { h: 'date', f: r => fmt(r.rendu_le) }, { h: '', f: r => `<button class="mini" data-act="grade" data-id="${r.eleve_id}">${t('grade')}</button>` }], d.rows)}</div></div>`;
}

let AIT = 'detect';
async function aiV(el) {
  const d = await api('ai'), pend = d.suggestions.filter(s => s.statut === 'en_attente'); ROWS.ai = d;
  const tabs = [['detect', 'learning_difficulties'], ['class', 'student_classification'], ['recs', 'ai_recs'], ['impact', 'impact_monitoring']];
  el.innerHTML = `<div class="ph"><h2>${t('n_ai')}</h2><button class="btn" data-act="gen-ai">✨ ${t('generate_suggestions')}</button></div><p class="notice">ℹ️ ${t('ai_note_t')}</p>
  <div class="tabs">${tabs.map(([k, l]) => `<button class="chip ${AIT === k ? 'on' : ''}" data-tab="${k}">${t(l)}${k === 'recs' && pend.length ? ' (' + pend.length + ')' : ''}</button>`).join('')}</div><div id="tb"></div>`;
  const draw = () => {
    const b = $('#tb', el);
    if (AIT === 'detect') b.innerHTML = `<div class="card">${insList(d.insights)}</div>`;
    if (AIT === 'class') b.innerHTML = `<div class="card">${table([{ h: 'student', f: s => `<a href="#/students/${s.id}">${esc(s.name)}</a><small>${esc(s.classe)}</small>` }, { h: 'average', f: s => s.avg == null ? '—' : s.avg + '%' }, { h: 'evidence', f: s => `${s.n} ${t('evaluations').toLowerCase()} · ${t('trend')} ${s.delta >= 0 ? '+' : ''}${s.delta} · ${t('low_recent')} ${s.low5}/5` }, { h: 'auto_label', f: s => badge(s.auto) }, { h: 'classification', f: s => badge(s.cls) + (s.override ? `<small>✎ ${esc(s.override.nom)}</small>` : '') }, { h: '', f: s => btn('classify', s.id, 'review_class') }], d.students)}</div>`;
    if (AIT === 'recs') b.innerHTML = d.suggestions.map(s => `<div class="sg"><div class="ch"><span class="nm">${avatar(s.prenom, 'sm')}<a href="#/students/${s.eleve_id}">${esc(s.prenom + ' ' + s.nom)}</a></span>${badge(s.statut)}</div><span class="tag">${esc(tr(s.type))}</span><h4>${esc(s.titre)}</h4><p class="muted" style="margin:0">${esc(s.description || '')}</p>${s.statut === 'en_attente' ? `<div class="btns"><button class="btn sm" data-act="ai-approve" data-id="${s.id}">✔ ${t('approve')}</button><button class="btn ghost sm" data-act="ai-modify" data-id="${s.id}">✎ ${t('modify')}</button><button class="btn ghost sm" data-act="ai-reject" data-id="${s.id}">✖ ${t('reject')}</button><button class="btn ghost sm" data-act="ai-renew" data-id="${s.id}">↻ ${t('request_new')}</button></div>` : `<small>${t('reviewed_by')} ${fmt(s.revu_le)}${s.note_enseignant ? ' · ' + esc(s.note_enseignant) : ''}</small>`}</div>`).join('') || `<div class="card"><p class="muted">${t('no_data')}</p></div>`;
    if (AIT === 'impact') b.innerHTML = `<div class="card"><p class="muted">${t('impact_note')}</p>${table([{ h: 'student', f: r => esc(r.student) }, { h: 'skill', f: r => esc(tr(r.skill)) }, { h: 'activity', f: r => esc(r.titre) }, { h: 'reviewed', f: r => fmt(r.revu_le) }, { h: 'before', f: r => r.before == null ? '—' : r.before + '%' }, { h: 'after', f: r => r.after == null ? `<span class="muted">${t('waiting')}</span>` : r.after + '%' }, { h: 'change', f: r => r.before != null && r.after != null ? trend(Math.round((r.after - r.before) * 10) / 10) : '' }], d.impact)}</div>`;
  };
  el.onclick = e => { const c = e.target.closest('[data-tab]'); if (c) { AIT = c.dataset.tab; $$('.chip', el).forEach(x => x.classList.toggle('on', x === c)); draw(); } };
  draw();
}

let RP = { type: 'class', classe: '', eleve: '', skill: 'grammar' };
async function reportsV(el) {
  const hp = new URLSearchParams(location.hash.split('?')[1] || ''); if (hp.get('type')) RP.type = hp.get('type'); if (hp.get('eleve')) RP.eleve = hp.get('eleve'); if (hp.get('classe')) RP.classe = hp.get('classe'); if (!RP.classe && L.classes[0]) RP.classe = L.classes[0].id;
  const stu = await api('students'), types = ['student', 'class', 'subject', 'progress', 'skills', 'intervention'];
  el.innerHTML = `<div class="ph"><h2>${t('n_reports')}</h2><div class="pa"><a class="btn ghost" id="rx">⬇ ${t('export_csv')}</a><button class="btn ghost" onclick="window.print()">🖨 PDF</button><button class="btn" id="rs" hidden>💾 ${t('save_report')}</button></div></div>
  <div class="card"><div class="filters"><select data-f="type">${types.map(x => `<option value="${x}" ${RP.type === x ? 'selected' : ''}>${esc(t('r_' + x))}</option>`).join('')}</select><select data-f="classe">${optsClasses().map(o => `<option value="${o[0]}" ${o[0] == RP.classe ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select><select data-f="eleve"><option value="">${t('student')}</option>${stu.map(s => `<option value="${s.id}" ${s.id == RP.eleve ? 'selected' : ''}>${esc(s.prenom + ' ' + s.nom)}</option>`).join('')}</select><select data-f="skill">${SK.map(k => `<option value="${k}" ${RP.skill === k ? 'selected' : ''}>${esc(tr(k))}</option>`).join('')}</select></div><div id="rb" class="rp"></div></div>`;
  const render = rep => `<h2>${esc(t(rep.title))}</h2>` + rep.tables.map(T => `<h3>${esc(tr(T.title))}</h3>${table(T.cols.map(c => ({ h: 'c_' + c, f: r => esc(typeof r[c] === 'string' && I[r[c]] ? t(r[c]) : (r[c] ?? '—')) })), T.rows)}`).join('');
  const load = async () => {
    const q = { ...RP, a: '' }; if (RP.type === 'student' && !RP.eleve) { $('#rb', el).innerHTML = `<p class="muted">${t('pick_student')}</p>`; $('#rs', el).hidden = true; return; }
    const rep = await api('reports', { q: hp.get('saved') ? { a: 'saved', id: hp.get('saved') } : q }); $('#rb', el).innerHTML = render(rep);
    $('#rx', el).href = 'api.php?' + new URLSearchParams({ r: 'reports', format: 'csv', annee: YEAR, ...RP }); $('#rs', el).hidden = RP.type !== 'student';
  };
  $$('[data-f]', el).forEach(i => i.onchange = () => { RP[i.dataset.f] = i.value; load(); }); $('#rs', el).onclick = () => ACT['save-report']({ id: RP.eleve }); await load();
}

async function notificationsV(el) {
  const d = await api('notifications');
  el.innerHTML = `<div class="ph"><h2>${t('n_notifications')} ${d.unread ? `<span class="bd actif">${d.unread}</span>` : ''}</h2><button class="btn ghost" data-act="read-all">✔ ${t('mark_all_read')}</button></div><div class="card" style="padding:0">${d.items.map(i => `<div class="nt ${i.read ? '' : 'unread'}" data-key="${esc(i.key)}" data-link="${esc(i.link)}"><span class="dot"></span><div style="flex:1">${esc(i.kind === 'admin' ? i.b : fill(t('nt_' + i.kind), { a: i.a, b: i.b, n: i.n }))}${i.msg ? `<small>${esc(i.msg)}</small>` : ''}<small>${fmtT(i.dt)}</small></div></div>`).join('') || `<p class="muted" style="padding:20px">${t('no_data')}</p>`}</div>`;
  el.onclick = async e => { const n = e.target.closest('.nt'); if (!n) return; await send('notifications', 'POST', { key: n.dataset.key }, { a: 'read' }); if (n.dataset.link) location.hash = n.dataset.link; else notificationsV(el); refreshBell(); };
}

async function settingsV(el) {
  const d = await api('settings'), p = d.profile, pf = d.prefs;
  const ck = (k, l) => `<label class="ck"><input type="checkbox" name="${k}" ${pf[k] == 1 ? 'checked' : ''}> ${t(l)}</label>`;
  el.innerHTML = `<div class="ph"><h2>${t('n_settings')}</h2></div><div class="grid2"><div class="card"><h3>${t('profile')}</h3><form id="pf2" class="fg"><label><span>${t('full_name')}</span><input name="nom" required value="${esc(p.nom)}"></label><label><span>${t('specialty')}</span><input name="specialite" value="${esc(p.specialite || '')}"></label><label><span>${t('email')}</span><input value="${esc(p.email)}" disabled></label><label><span>${t('school')}</span><input value="${esc(p.ecole || '')}" disabled></label>
    <div class="full"><b>${t('notif_prefs')}</b>${ck('notif_exercice', 'pf_exercice')}${ck('notif_retard', 'pf_retard')}${ck('notif_resultats', 'pf_resultats')}${ck('notif_ia', 'pf_ia')}${ck('notif_rapports', 'pf_rapports')}</div><div class="mf full"><button class="btn">${t('save')}</button></div></form></div>
  <div class="card"><h3>${t('subjects_taught')}</h3><div class="tags">${d.subjects.map(s => `<span class="tag">${esc(s['nom_' + LANG] || s.nom_en)}</span>`).join('') || `<span class="muted">—</span>`}</div><h3 class="sp">${t('assigned_classes')}</h3><div class="tags">${d.classes.map(c => `<span class="tag">${esc(c.nom)} · ${c.nb}</span>`).join('') || `<span class="muted">—</span>`}</div>
  <h3 class="sp">${t('language')}</h3><select id="lg2">${['en', 'fr', 'ar'].map(c => `<option value="${c}" ${LANG === c ? 'selected' : ''}>${{ en: 'English', fr: 'Français', ar: 'العربية' }[c]}</option>`).join('')}</select>
  <h3 class="sp">${t('privacy')}</h3><p class="muted">${t('privacy_note')}</p><button class="btn ghost" data-act="pwd">🔑 ${t('change_password')}</button></div></div>`;
  $('#pf2', el).onsubmit = async e => { e.preventDefault(); const fd = new FormData(e.target), b = { nom: fd.get('nom'), specialite: fd.get('specialite') }; ['notif_exercice', 'notif_retard', 'notif_resultats', 'notif_ia', 'notif_rapports'].forEach(k => b[k] = fd.get(k) ? 1 : 0); await send('settings', 'PUT', b); ME.nom = b.nom; toast(t('saved')); shell(); route(); };
  $('#lg2', el).onchange = e => { setLang(e.target.value); shell(); route(); };
}

// ---------- scan du QR code & cartes d'étudiant ----------
let SCAN = null;
function stopScan() { if (SCAN) { clearInterval(SCAN.iv); if (SCAN.stream) SCAN.stream.getTracks().forEach(x => x.stop()); SCAN = null; } }
async function scanV(el) {
  const ok = 'BarcodeDetector' in window && navigator.mediaDevices && navigator.mediaDevices.getUserMedia;
  el.innerHTML = `<div class="ph"><h2>${t('n_scan')}</h2></div><div class="grid2"><div class="card"><h3>📷 ${t('scan_camera')}</h3>${ok ? `<video id="vid" playsinline muted style="width:100%;border-radius:14px;background:#111;min-height:220px"></video><div class="pa" style="margin-top:10px"><button class="btn" id="stc">${t('start_camera')}</button></div>` : `<p class="notice">${t('scan_unsupported')}</p>`}<p class="muted" id="sm"></p></div>
  <div class="card"><h3>⌨️ ${t('scan_manual')}</h3><form id="mf" class="fg"><label class="full"><span>${t('scan_code_label')}</span><input name="code" placeholder="LUM-00001" required></label><div class="mf full"><button class="btn">${t('open_profile')}</button></div></form>
  <h3 class="sp">ℹ️ ${t('scan_how')}</h3><ol class="tl"><li>${t('scan_s1')}</li><li>${t('scan_s2')}</li><li>${t('scan_s3')}</li></ol></div></div>`;
  const msg = m => { const n = $('#sm', el); if (n) n.textContent = m; };
  const go = async q => { try { const r = await api('scan', { q }); stopScan(); location.hash = '#/students/' + r.id; } catch (e) { msg(tr((e && e.error) || 'server')); if (SCAN) setTimeout(() => { if (SCAN) SCAN.done = false; }, 2000); } };
  $('#mf', el).onsubmit = e => { e.preventDefault(); go({ code: new FormData(e.target).get('code') }); };
  if (ok) $('#stc', el).onclick = async () => {
    try {
      stopScan(); const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }), v = $('#vid', el); v.srcObject = stream; await v.play(); msg(t('scan_wait'));
      const det = new BarcodeDetector({ formats: ['qr_code'] }); let busy = false;
      SCAN = { stream, done: false, iv: setInterval(async () => {
        if (busy || !SCAN || SCAN.done) return; busy = true;
        try { const r = await det.detect(v); if (r.length) { const m = /[?&]t=([a-f0-9]{24})/.exec(r[0].rawValue) || /^([a-f0-9]{24})$/.exec(r[0].rawValue); if (m) { SCAN.done = true; go({ t: m[1] }); } else msg(t('scan_bad')); } } catch (e) { }
        busy = false; }, 450) };
    } catch (e) { msg(String((e && e.message) || e)); }
  };
}
const cardOpts = (reload, title, back) => ({ title, back, reload, onRegen: id => send('cards', 'POST', null, { id, a: 'regen' }), onPhoto: (id, file) => { const fd = new FormData(); fd.append('photo', file); return api('cards', { method: 'POST', q: { id, a: 'photo' }, form: fd }); } });
async function cardsClassV(el, id) { const l = await api('cards', { q: { classe: id } }); Card.page(el, l, cardOpts(() => cardsClassV(el, id), t('student_cards'), '#/classes/' + id)); }
async function cardOneV(el, id) { const l = await api('cards', { q: { eleve: id } }); Card.page(el, l, cardOpts(() => cardOneV(el, id), t('student_card'), '#/students/' + id)); }

// ---------- actions ----------
const confirmDo = async fn => { if (confirm(t('confirm'))) { try { await fn(); toast(t('saved')); route(); } catch (e) { } } };
const ACT = {
  'add-student': () => studentForm(), 'edit-student': d => studentForm(ROWS.students[d.id]), 'view-student': d => { location.hash = '#/students/' + d.id; },
  'arch-student': d => confirmDo(() => send('students', 'DELETE', null, { id: d.id })),
  'add-result': d => resultForm(d.id), 'edit-result': d => resultForm(ROWS.cur, ROWS.results[d.id]),
  'save-report': async d => { await send('reports', 'POST', { eleve: d.id, titre: 'Student report', annee: YEAR }, { a: 'save', type: 'student' }); toast(t('saved')); },
  'new-ex': d => exerciseModal(d && d.id ? { classe_id: d.id } : null), 'assign-ex': d => assignModal(ROWS.ex?.[d.id] || ROWS.exd.exercise),
  'edit-ex': async d => { const r = await api('exercises', { q: { id: d.id } }); exerciseModal(r.exercise, r.questions); },
  'pub-ex': d => confirmDo(() => send('exercises', 'POST', { statut: ROWS.ex[d.id].statut === 'publie' ? 'brouillon' : 'publie' }, { id: d.id, a: 'status' })),
  'del-ex': d => confirmDo(() => send('exercises', 'DELETE', null, { id: d.id })),
  grade: d => gradeForm(ROWS.exd.exercise.id, ROWS.exd.rows.find(r => r.eleve_id == d.id)),
  'gen-ai': async () => { const r = await send('ai', 'POST', null, { a: 'generate' }); toast(t('generated') + ': ' + r.created); route(); },
  'ai-approve': d => confirmDo(() => send('ai', 'POST', null, { id: d.id, a: 'approve' })), 'ai-reject': d => confirmDo(() => send('ai', 'POST', {}, { id: d.id, a: 'reject' })), 'ai-renew': d => confirmDo(() => send('ai', 'POST', null, { id: d.id, a: 'renew' })),
  'ai-modify': d => modifyForm(ROWS.ai.suggestions.find(s => s.id == d.id)), classify: d => classifyForm(ROWS.ai.students.find(s => s.id == d.id)),
  'read-all': async () => { await send('notifications', 'POST', null, { a: 'readall' }); route(); refreshBell(); }, pwd: pwdForm, burger: () => document.body.classList.toggle('nav-open'), logout: () => { },
};

// ---------- coquille & routeur ----------
const NAV = [['dashboard', '🏠'], ['classes', '👥'], ['students', '🧑‍🎓'], ['scan', '📷'], ['progress', '📈'], ['exercises', '📝'], ['ai', '🤖'], ['reports', '📊'], ['notifications', '🔔'], ['settings', '⚙️']];
function shell() {
  $('#app').innerHTML = `<div class="app"><aside class="side"><div class="brand">🎓 <b>LUMETRA</b><small>TEACHER</small></div><nav class="nav">${NAV.map(([k, i]) => `<a href="#/${k}" data-k="${k}"><span>${i}</span>${esc(t('n_' + k))}</a>`).join('')}</nav><div class="quote">“${t('slogan')}”</div><button class="btn ghost out" data-act="logout">⎋ ${t('logout')}</button></aside>
  <div class="col"><header class="top"><button class="burger" data-act="burger">☰</button><div class="search"><input id="gs" placeholder="${esc(t('search_t'))}" autocomplete="off"><div id="sr" class="dd"></div></div>
  <select id="yr" title="${esc(t('year'))}">${(L.years || []).map(y => `<option ${y === YEAR ? 'selected' : ''}>${esc(y)}</option>`).join('')}</select>
  <select id="lg">${['en', 'fr', 'ar'].map(c => `<option value="${c}" ${LANG === c ? 'selected' : ''}>${{ en: 'English', fr: 'Français', ar: 'العربية' }[c]}</option>`).join('')}</select>
  <a class="icon" href="#/notifications">🔔<i id="bc" hidden></i></a>
  <div class="dwrap"><button class="prof" id="pf"><span class="av">${init(ME.nom)}</span><span class="pn">${esc(ME.nom)}<small>${t('enseignant_role')}</small></span></button><div class="dd" id="pd"><a href="#/settings">⚙️ ${t('n_settings')}</a><a data-act="pwd">🔑 ${t('change_password')}</a><a data-act="logout">⎋ ${t('logout')}</a></div></div></header><main id="main"></main></div></div>`;
  $('#lg').onchange = e => { setLang(e.target.value); shell(); route(); refreshBell(); };
  $('#yr').onchange = e => { YEAR = e.target.value; route(); };
  $('#pf').onclick = e => { e.stopPropagation(); $('#pd').classList.toggle('on'); };
  let tm; $('#gs').oninput = e => { clearTimeout(tm); tm = setTimeout(async () => { const q = e.target.value.trim(), box = $('#sr'); if (q.length < 2) { box.classList.remove('on'); return; }
    const r = await api('search', { q: { q } }), it = [...r.students.map(x => [`#/students/${x.id}`, '🧑‍🎓 ' + x.name, x.classe]), ...r.classes.map(x => [`#/classes/${x.id}`, '👥 ' + x.name, ''])];
    box.innerHTML = it.length ? it.map(i => `<a href="${esc(i[0])}"><b>${esc(i[1])}</b><small>${esc(i[2])}</small></a>`).join('') : `<p class="muted">${t('no_data')}</p>`; box.classList.add('on'); }, 250); };
}
async function refreshBell() { try { const d = await api('notifications'), b = $('#bc'); if (b) { b.hidden = !d.unread; b.textContent = d.unread; } } catch (e) { } }
function route() {
  stopScan();
  const [path] = (location.hash.replace(/^#\/?/, '') || 'dashboard').split('?'), [name, id] = path.split('/');
  const map = { dashboard, classes: id ? classDetail : classesV, students: id ? studentDetail : studentsV, progress: progressV, exercises: id ? exerciseDetail : exercisesV, ai: aiV, reports: reportsV, notifications: notificationsV, settings: settingsV, scan: scanV, cards: cardsClassV, card: cardOneV };
  const k = map[name] ? name : 'dashboard'; $$('.nav a').forEach(a => a.classList.toggle('on', a.dataset.k === k)); document.body.classList.remove('nav-open');
  const box = document.createElement('div'); box.className = 'view'; $('#main').replaceChildren(box); box.innerHTML = `<p class="muted">${t('loading')}</p>`;
  Promise.resolve(map[k](box, id)).catch(e => { box.innerHTML = `<p class="err">${esc(tr((e && e.error) || 'server'))}</p>`; console.error(e); });
}
document.addEventListener('click', async e => {
  const a = e.target.closest('[data-act]');
  if (a && ACT[a.dataset.act]) { if (a.dataset.act === 'logout') { await fetch('../auth.php?a=logout', { method: 'POST', headers: { 'X-CSRF': BOOT.csrf } }); location.href = '../login.php'; return; } ACT[a.dataset.act](a.dataset); return; }
  const r = e.target.closest('[data-href]'); if (r && !e.target.closest('button,a')) location.hash = r.dataset.href;
  if (!e.target.closest('.dwrap,.search')) $$('.dd.on').forEach(d => d.classList.remove('on'));
});
window.addEventListener('hashchange', route);
(async () => { await loadL(); shell(); route(); refreshBell(); })();
