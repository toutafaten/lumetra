'use strict';
/* Lumetra Admin – interface web (SPA) : tableau de bord, écoles, utilisateurs, élèves, enseignants,
   structure académique, programmes, IA, rapports, notifications, paramètres, audit. */
const BOOT = window.BOOT, ME = BOOT.user, SUPER = ME.role === 'super_admin';
const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = d => d ? String(d).slice(0, 10) : '—';
const fmtT = d => d ? String(d).slice(0, 16).replace('T', ' ') : '—';
const nice = s => String(s).replace(/_/g, ' ').replace(/^./, c => c.toUpperCase());
const tr = k => (I[k] ? t(k) : nice(k));
const sc = n => n >= 70 ? '#2E9B54' : n >= 50 ? '#E8A21A' : '#C62D3F';
const CYC = ['primaire', 'moyen', 'secondaire'];
let L = {}, ROWS = {};

function toast(m, bad) { const d = document.createElement('div'); d.className = 'toast' + (bad ? ' bad' : ''); d.textContent = m; document.body.appendChild(d); setTimeout(() => d.remove(), 3500); }

async function api(r, o = {}) {
  const u = new URL('api.php', location.href); u.searchParams.set('r', r);
  for (const [k, v] of Object.entries(o.q || {})) if (v !== '' && v != null) u.searchParams.set(k, v);
  const init = { method: o.method || 'GET', headers: { 'X-CSRF': BOOT.csrf }, credentials: 'same-origin' };
  if (o.form) init.body = o.form; else if (o.body) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(o.body); }
  const res = await fetch(u, init);
  if (res.status === 401) { location.href = 'login.php'; throw { error: 'unauthenticated' }; }
  const d = await res.json().catch(() => ({ error: 'server' }));
  if (!res.ok) { toast(tr(d.error || 'server'), true); throw d; }
  return d;
}
const send = (r, method, body, q) => api(r, { method, body, q });
const loadL = async () => { L = await api('lookups'); };

// ---------- composants ----------
const badge = s => `<span class="bd ${esc(s)}">${esc(tr(s))}</span>`;
const btn = (act, id, label, cls = 'mini') => `<button class="${cls}" data-act="${act}" data-id="${esc(id)}" title="${esc(t({ edit: 'edit', view: 'view', del: 'delete', key: 'reset_pwd', off: 'disable', on: 'enable', ok: 'approve' }[label] || label))}">${{ edit: '✎', view: '👁', del: '🗑', key: '🔑', off: '⏸', on: '▶', ok: '✔', card: '🪪' }[label] || esc(t(label))}</button>`;
function modal(title, html) {
  const m = document.createElement('div'); m.className = 'modal';
  m.innerHTML = `<div class="box"><div class="mh"><b>${esc(title)}</b><button class="x" data-close>×</button></div>${html}</div>`;
  m.addEventListener('click', e => { if (e.target === m || e.target.closest('[data-close]')) m.remove(); });
  document.body.appendChild(m); return m;
}
function field(f, v) {
  const val = v[f.k] ?? '', lab = `<label class="${f.type === 'textarea' || f.type === 'multi' ? 'full' : ''}"><span>${esc(t(f.l))}${f.req ? ' *' : ''}</span>`;
  if (f.type === 'select') return `${lab}<select name="${f.k}">${f.opts.map(o => `<option value="${esc(o[0])}" ${String(o[0]) === String(val) ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select></label>`;
  if (f.type === 'multi') { const sel = (val || []).map(String); return `${lab}<select name="${f.k}" multiple size="5">${f.opts.map(o => `<option value="${esc(o[0])}" ${sel.includes(String(o[0])) ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select></label>`; }
  if (f.type === 'textarea') return `${lab}<textarea name="${f.k}" rows="3">${esc(val)}</textarea></label>`;
  if (f.type === 'file') return `${lab}<input type="file" name="${f.k}"></label>`;
  return `${lab}<input name="${f.k}" type="${f.type || 'text'}" value="${esc(String(val).replace(' ', f.type === 'datetime-local' ? 'T' : ' '))}" ${f.req ? 'required' : ''}></label>`;
}
function formModal(title, fields, vals, save) {
  const m = modal(t(title), `<form class="fg">${fields.map(f => field(f, vals)).join('')}<div class="mf full"><button type="button" class="btn ghost" data-close>${t('cancel')}</button><button class="btn">${t('save')}</button></div></form>`);
  $('form', m).onsubmit = async e => {
    e.preventDefault(); const fd = new FormData(e.target), d = {};
    for (const f of fields) d[f.k] = f.type === 'multi' ? fd.getAll(f.k) : fd.get(f.k);
    try { await save(d, fd); m.remove(); toast(t('saved')); await loadL(); route(); } catch (x) { /* erreur déjà affichée */ }
  };
}
function table(cols, rows, href) {
  return `<div class="tw"><table><thead><tr>${cols.map(c => `<th>${c.h ? esc(tr(c.h)) : ''}</th>`).join('')}</tr></thead><tbody>${rows.length ? rows.map(r => `<tr ${href ? `class="lnk" data-href="${esc(href(r))}"` : ''}>${cols.map(c => `<td>${c.f(r)}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${cols.length}" class="empty">${t('no_data')}</td></tr>`}</tbody></table></div>`;
}
const pager = d => { const n = Math.ceil(d.total / d.per); return n < 2 ? '' : `<div class="pg"><button data-pg="${d.page - 1}" ${d.page < 2 ? 'disabled' : ''}>‹</button><span>${d.page} / ${n} · ${d.total}</span><button data-pg="${d.page + 1}" ${d.page >= n ? 'disabled' : ''}>›</button></div>`; };
const fHtml = f => f.opts
  ? `<select data-f="${f.k}"><option value="">${esc(t(f.l))}: ${t('all')}</option>${(typeof f.opts === 'function' ? f.opts() : f.opts).map(o => `<option value="${esc(o[0])}">${esc(o[1])}</option>`).join('')}</select>`
  : `<input data-f="${f.k}" placeholder="${esc(t(f.l))}" type="search">`;

async function listView(el, cfg) {
  const st = { page: 1, f: {} }; if (cfg.res === 'students') window.STF = st.f;
  el.innerHTML = `<div class="ph"><h2>${esc(t(cfg.title))}</h2><div class="pa">${cfg.extra || ''}${cfg.csv ? `<a class="btn ghost" id="csv">⬇ ${t('export_csv')}</a>` : ''}${cfg.add ? `<button class="btn" id="add">＋ ${esc(t(cfg.add.l))}</button>` : ''}</div></div><div class="card"><div class="filters">${cfg.filters.map(fHtml).join('')}</div><div id="tb"></div></div>`;
  const load = async () => {
    const d = await api(cfg.res, { q: { ...st.f, page: st.page } });
    ROWS[cfg.res] = Object.fromEntries(d.rows.map(r => [r.id, r]));
    $('#tb', el).innerHTML = table(cfg.cols, d.rows, cfg.href) + pager(d);
    if (cfg.csv) $('#csv', el).href = 'api.php?' + new URLSearchParams({ r: cfg.res, format: 'csv', ...st.f });
  };
  let tm;
  $$('[data-f]', el).forEach(i => i.addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(() => { st.f[i.dataset.f] = i.value; st.page = 1; load(); }, 250); }));
  el.onclick = e => { const p = e.target.closest('[data-pg]'); if (p && !p.disabled) { st.page = +p.dataset.pg; load(); } };
  if (cfg.add) $('#add', el).onclick = cfg.add.fn;
  await load();
}

// ---------- graphiques (SVG / CSS, sans bibliothèque) ----------
function lineChart(labels, series) {
  const W = 640, H = 240, P = 34, max = Math.max(5, ...series.flatMap(s => s.data));
  const x = i => P + (W - 2 * P) * (labels.length < 2 ? .5 : i / (labels.length - 1)), y = v => H - P - (H - 2 * P) * v / max;
  let g = '';
  for (let i = 0; i <= 4; i++) { const v = max * i / 4; g += `<line x1="${P}" x2="${W - P}" y1="${y(v)}" y2="${y(v)}" stroke="#f0d9de"/><text x="${P - 6}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="#7a6a6e">${Math.round(v)}</text>`; }
  g += labels.map((l, i) => `<text x="${x(i)}" y="${H - 8}" text-anchor="middle" font-size="11" fill="#7a6a6e">${esc(l)}</text>`).join('');
  series.forEach(s => {
    g += `<polyline points="${s.data.map((v, i) => `${x(i)},${y(v)}`).join(' ')}" fill="none" stroke="${s.color}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>`;
    g += s.data.map((v, i) => `<circle cx="${x(i)}" cy="${y(v)}" r="4.5" fill="#fff" stroke="${s.color}" stroke-width="2"><title>${v}</title></circle>`).join('');
  });
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" dir="ltr">${g}</svg>`;
}
const bars = items => items.length ? items.map(i => `<div class="bar"><span>${esc(i.l)}</span><div class="bt"><i style="width:${Math.max(2, Math.min(100, i.p))}%;background:${i.c || 'var(--p)'}"></i></div><b>${esc(i.v)}</b></div>`).join('') : `<p class="muted">${t('no_data')}</p>`;
function donut(items) {
  const tot = items.reduce((a, i) => a + i.v, 0), C = 2 * Math.PI * 40; let off = 0;
  const arcs = items.filter(i => i.v).map(i => { const len = C * i.v / tot, s = `<circle cx="50" cy="50" r="40" fill="none" stroke="${i.c}" stroke-width="16" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}"/>`; off += len; return s; }).join('');
  return `<svg viewBox="0 0 100 100" class="donut"><g transform="rotate(-90 50 50)"><circle cx="50" cy="50" r="40" fill="none" stroke="#f3e6e9" stroke-width="16"/>${arcs}</g><text x="50" y="56" text-anchor="middle" font-size="18" font-weight="700" fill="#2b1b1f">${tot}</text></svg>`;
}
const legend = items => `<div class="lg">${items.map(i => `<span><i style="background:${i.c}"></i>${esc(i.l)} <b>${i.v}</b></span>`).join('')}</div>`;

// ---------- options de formulaires ----------
const sn = s => s['nom_' + LANG] || s.nom_en;
const cycO = () => CYC.map(c => [c, t(c)]);
const statO = a => a.map(s => [s, tr(s)]);
const schoolO = () => L.schools.map(s => [s.id, s.nom]);
const classO = () => [['', '—'], ...L.classes.map(c => [c.id, `${c.nom} · ${(L.schools.find(s => s.id == c.etablissement_id) || {}).nom || ''}`])];
const yearO = () => L.years.map(y => [y.libelle, y.libelle]);
const lvlO = () => [1, 2, 3, 4, 5].map(n => [n, n]);
const idq = r => r.id ? { id: r.id } : {};

// ---------- formulaires ----------
const schoolForm = (r = {}) => formModal(r.id ? 'edit' : 'add_school', [
  { k: 'nom', l: 'school_name', req: 1 }, { k: 'code', l: 'school_id' }, { k: 'wilaya', l: 'wilaya' }, { k: 'commune', l: 'commune' },
  { k: 'cycle', l: 'school_type', type: 'select', opts: cycO() },
  { k: 'type', l: 'ownership', type: 'select', opts: statO(['public', 'prive', 'soutien']) },
  ...(r.id ? [] : [{ k: 'statut', l: 'status', type: 'select', opts: statO(['actif', 'inactif']) }]),
], r, d => send('schools', r.id ? 'PUT' : 'POST', d, idq(r)));

const userForm = (r = {}) => formModal(r.id ? 'edit' : 'add_user', [
  { k: 'nom', l: 'name', req: 1 }, { k: 'email', l: 'email', type: 'email', req: 1 },
  ...(r.id ? [] : [{ k: 'password', l: 'password', type: 'password', req: 1 }]),
  { k: 'role', l: 'role', type: 'select', opts: statO(r.role === 'eleve' ? ['eleve'] : SUPER ? ['super_admin', 'admin', 'direction', 'enseignant'] : ['admin', 'direction', 'enseignant']) },
  ...(SUPER ? [{ k: 'etablissement_id', l: 'school', type: 'select', opts: [['', '—'], ...schoolO()] }] : []),
  ...(r.id ? [{ k: 'statut', l: 'status', type: 'select', opts: statO(['actif', 'suspendu', 'en_attente']) }] : []),
], { statut: 'actif', role: 'enseignant', ...r }, d => send('users', r.id ? 'PUT' : 'POST', d, idq(r)));

const teacherForm = (r = {}) => formModal(r.id ? 'edit' : 'add_teacher', [
  { k: 'nom', l: 'name', req: 1 }, { k: 'email', l: 'email', type: 'email', req: 1 },
  ...(r.id ? [] : [{ k: 'password', l: 'password', type: 'password', req: 1 }]),
  { k: 'specialite', l: 'specialty' },
  ...(SUPER ? [{ k: 'etablissement_id', l: 'school', type: 'select', opts: schoolO() }] : []),
  { k: 'statut', l: 'status', type: 'select', opts: statO(['actif', 'suspendu', 'en_attente']) },
  { k: 'matiere_ids', l: 'assigned_subjects', type: 'multi', opts: L.subjects.map(s => [s.id, sn(s)]) },
  { k: 'classe_ids', l: 'classes', type: 'multi', opts: L.classes.map(c => [c.id, `${c.nom} · ${(L.schools.find(s => s.id == c.etablissement_id) || {}).nom || ''}`]) },
], { statut: 'actif', etablissement_id: (L.schools[0] || {}).id, ...r, matiere_ids: (r.matiere_ids || '').split(',').filter(Boolean), classe_ids: (r.classe_ids || '').split(',').filter(Boolean) },
  d => send('teachers', r.id ? 'PUT' : 'POST', d, idq(r)));

const studentForm = (r = {}) => formModal(r.id ? 'edit' : 'add_student', [
  { k: 'prenom', l: 'first_name', req: 1 }, { k: 'nom', l: 'last_name', req: 1 },
  { k: 'date_naissance', l: 'birth_date', type: 'date' }, { k: 'sexe', l: 'sex', type: 'select', opts: [['', '—'], ['F', t('sex_f')], ['M', t('sex_m')]] },
  ...(SUPER ? [{ k: 'etablissement_id', l: 'school', type: 'select', opts: schoolO() }] : []),
  { k: 'classe_id', l: 'class', type: 'select', opts: classO() },
  { k: 'annee_scolaire', l: 'year', type: 'select', opts: yearO() },
  { k: 'cycle', l: 'cycle', type: 'select', opts: cycO() }, { k: 'niveau', l: 'level', type: 'select', opts: lvlO() },
], { annee_scolaire: L.settings.current_year, cycle: 'primaire', niveau: 1, etablissement_id: (L.schools[0] || {}).id, ...r }, d => send('students', r.id ? 'PUT' : 'POST', d, idq(r)));

const classForm = (r = {}) => formModal(r.id ? 'edit' : 'add_class', [
  { k: 'nom', l: 'class_name', req: 1 }, { k: 'cycle', l: 'cycle', type: 'select', opts: cycO() }, { k: 'niveau', l: 'level', type: 'select', opts: lvlO() },
  ...(SUPER ? [{ k: 'etablissement_id', l: 'school', type: 'select', opts: schoolO() }] : []),
  { k: 'enseignant_id', l: 'teacher', type: 'select', opts: [['', '—'], ...L.teachers.map(x => [x.id, x.nom])] },
], { cycle: 'primaire', niveau: 1, etablissement_id: (L.schools[0] || {}).id, ...r }, d => send('classes', r.id ? 'PUT' : 'POST', d, idq(r)));

const levelForm = (r = {}) => formModal(r.id ? 'edit' : 'add_level', [
  { k: 'cycle', l: 'cycle', type: 'select', opts: cycO() }, { k: 'numero', l: 'level', type: 'number', req: 1 },
  { k: 'code', l: 'code', req: 1 }, { k: 'libelle', l: 'name', req: 1 }, { k: 'ordre', l: 'order', type: 'number', req: 1 },
], { cycle: 'primaire', ...r }, d => send('levels', r.id ? 'PUT' : 'POST', d, idq(r)));

const yearForm = () => formModal('create_year', [
  { k: 'libelle', l: 'year', req: 1 }, { k: 'date_debut', l: 'start_date', type: 'date' }, { k: 'date_fin', l: 'end_date', type: 'date' },
  { k: 'courante', l: 'current', type: 'select', opts: [['0', t('no')], ['1', t('yes')]] },
], { libelle: '2027/2028', courante: '0' }, d => send('years', 'POST', d));

const subjectForm = (r = {}) => formModal(r.id ? 'edit' : 'add_subject', [
  { k: 'code', l: 'code', req: 1 }, { k: 'nom_en', l: 'name_en', req: 1 }, { k: 'nom_fr', l: 'name_fr', req: 1 }, { k: 'nom_ar', l: 'name_ar', req: 1 },
  { k: 'statut', l: 'status', type: 'select', opts: statO(['actif', 'archive']) },
], { statut: 'actif', ...r }, d => send('subjects', r.id ? 'PUT' : 'POST', d, idq(r)));

const courseForm = (r = {}) => formModal(r.id ? 'edit' : 'add_lesson', [
  { k: 'matiere_id', l: 'subject', type: 'select', opts: L.subjects.map(s => [s.id, sn(s)]) },
  { k: 'cycle', l: 'cycle', type: 'select', opts: cycO() }, { k: 'niveau', l: 'level', type: 'select', opts: lvlO() },
  { k: 'type', l: 'type', type: 'select', opts: statO(['lesson', 'grammar', 'vocabulary', 'exercise', 'resource']) },
  { k: 'titre', l: 'title', req: 1 }, { k: 'objectifs', l: 'objectives', type: 'textarea' },
  { k: 'statut', l: 'status', type: 'select', opts: statO(['actif', 'archive']) }, { k: 'fichier', l: 'file', type: 'file' },
], { statut: 'actif', type: 'lesson', matiere_id: SUB.id, cycle: SUB.cycle, niveau: 1, ...r },
  (d, fd) => { fd.delete('matiere_ids'); return api('courses', { method: 'POST', q: idq(r), form: fd }); });

const notifForm = () => formModal('new_notification', [
  { k: 'titre', l: 'title', req: 1 }, { k: 'message', l: 'message', type: 'textarea', req: 1 },
  { k: 'cible', l: 'target', type: 'select', opts: (SUPER ? ['tous', 'enseignants', 'eleves', 'ecole', 'classe'] : ['enseignants', 'eleves', 'ecole', 'classe']).map(c => [c, t('t_' + c)]) },
  { k: 'ecole_id', l: 'school', type: 'select', opts: schoolO() }, { k: 'classe_id', l: 'class', type: 'select', opts: classO().slice(1) },
  { k: 'planifiee_le', l: 'schedule', type: 'datetime-local' },
], {}, d => send('notifications', 'POST', { titre: d.titre, message: d.message, cible: d.cible, cible_id: d.cible === 'ecole' ? d.ecole_id : d.cible === 'classe' ? d.classe_id : '', planifiee_le: d.planifiee_le ? d.planifiee_le.replace('T', ' ') : '' }));

const pwdForm = () => formModal('change_password', [
  { k: 'old', l: 'current_password', type: 'password', req: 1 }, { k: 'new', l: 'new_password', type: 'password', req: 1 },
], {}, d => send('password', 'POST', d));

// ---------- vues ----------
async function dashboard(el) {
  const d = await api('dashboard');
  const cards = [['🏫', 'total_schools', d.stats.schools], ['🎓', 'total_students', d.stats.students], ['👩‍🏫', 'total_teachers', d.stats.teachers], ['✅', 'exercises_done', d.stats.exercises]];
  const ser = { students: ['new_students', '#8B1A2F'], teachers: ['new_teachers', '#C95A72'], schools: ['new_schools', '#E8A21A'], exercises: ['exercises_done', '#2E9B54'] };
  el.innerHTML = `<div class="ph"><h2>${t('n_dashboard')}</h2></div>
  <div class="grid4">${cards.map(c => `<div class="stat"><span class="ic">${c[0]}</span><b>${Number(c[2]).toLocaleString('en')}</b><small>${t(c[1])}</small></div>`).join('')}</div>
  <div class="grid2"><div class="card"><div class="ch"><h3>${t('analytics')}</h3><div class="chips" id="chips">${Object.entries(ser).map(([k, v], i) => `<button class="chip ${i ? '' : 'on'}" data-s="${k}">${t(v[0])}</button>`).join('')}</div></div><div id="chart"></div></div>
  <div class="card"><h3>${t('quick_actions')}</h3><div class="qa">
    ${SUPER ? `<button class="btn" data-act="q-school">🏫 ${t('add_school')}</button>` : ''}<button class="btn ghost" data-act="q-student">🎓 ${t('add_student')}</button>
    <button class="btn ghost" data-act="q-teacher">👩‍🏫 ${t('add_teacher')}</button>${SUPER ? `<button class="btn ghost" data-act="q-year">📅 ${t('create_year')}</button><button class="btn ghost" data-act="q-subject">📚 ${t('add_subject')}</button>` : ''}</div></div></div>
  <div class="card"><h3>${t('recent_activity')}</h3>${d.activity.length ? `<ul class="act">${d.activity.map(a => `<li><span class="dot ${a.resultat === 'ok' ? '' : 'bad'}"></span><div><b>${esc(nice(a.action))}</b> <span class="muted">${esc(a.objet || '')}</span><small>${esc(a.nom || '—')} · ${fmtT(a.cree_le)}</small></div></li>`).join('')}</ul>` : `<p class="muted">${t('no_data')}</p>`}</div>`;
  const draw = k => { $('#chart', el).innerHTML = lineChart(d.months, [{ data: d.series[k], color: ser[k][1] }]); };
  draw('students');
  $('#chips', el).onclick = e => { const k = e.target.dataset.s; if (!k) return; $$('.chip', el).forEach(c => c.classList.toggle('on', c === e.target)); draw(k); };
}

const schoolsV = el => listView(el, {
  title: 'n_schools', res: 'schools', add: SUPER && { l: 'add_school', fn: () => schoolForm() }, href: r => `#/schools/${r.id}`, csv: false,
  filters: [{ k: 'q', l: 'search' }, { k: 'wilaya', l: 'wilaya', opts: () => L.wilayas.map(w => [w, w]) }, { k: 'cycle', l: 'school_type', opts: cycO }, { k: 'statut', l: 'status', opts: () => statO(['actif', 'inactif']) }],
  cols: [{ h: 'school_name', f: r => `<b>${esc(r.nom)}</b>` }, { h: 'school_id', f: r => esc(r.code || '—') }, { h: 'wilaya', f: r => esc(r.wilaya || '—') }, { h: 'commune', f: r => esc(r.commune || '—') },
    { h: 'school_type', f: r => esc(tr(r.cycle)) }, { h: 'nb_students', f: r => r.nb_eleves }, { h: 'nb_teachers', f: r => r.nb_enseignants }, { h: 'status', f: r => badge(r.statut) },
    { h: '', f: r => `<div class="ra">${btn('school-edit', r.id, 'edit')}${SUPER ? btn('school-toggle', r.id, r.statut === 'actif' ? 'suspend' : 'activate') : ''}</div>` }],
});

async function schoolDetail(el, id) {
  const d = await api('schools', { q: { id } }), s = d.school;
  ROWS.schools = { [s.id]: s };
  el.innerHTML = `<div class="ph"><h2><a href="#/schools" class="back">‹</a> ${esc(s.nom)} ${badge(s.statut)}</h2><div class="pa">${btn('school-edit', s.id, 'edit', 'btn ghost')}${SUPER ? btn('school-toggle', s.id, s.statut === 'actif' ? 'suspend' : 'activate', 'btn ghost') : ''}</div></div>
  <div class="grid2"><div class="card"><h3>${t('general_info')}</h3><dl class="kv"><dt>${t('school_id')}</dt><dd>${esc(s.code || '—')}</dd><dt>${t('wilaya')}</dt><dd>${esc(s.wilaya || '—')}</dd><dt>${t('commune')}</dt><dd>${esc(s.commune || '—')}</dd><dt>${t('school_type')}</dt><dd>${esc(tr(s.cycle))}</dd><dt>${t('ownership')}</dt><dd>${esc(tr(s.type))}</dd><dt>${t('created')}</dt><dd>${fmt(s.cree_le)}</dd></dl></div>
  <div class="card"><h3>${t('perf_stats')}</h3>${bars(d.perf.map(p => ({ l: tr(p.matiere), v: p.avg + '%', p: +p.avg, c: sc(+p.avg) })))}<h3 class="sp">${t('levels')}</h3>${bars(d.levels.map(l => ({ l: tr(l.cycle) + ' ' + l.niveau, v: l.n, p: Math.min(100, l.n * 8) })))}</div></div>
  <div class="card"><h3>${t('n_teachers')} (${d.teachers.length})</h3>${table([{ h: 'name', f: r => esc(r.nom) }, { h: 'email', f: r => esc(r.email) }, { h: 'specialty', f: r => esc(r.specialite || '—') }, { h: 'status', f: r => badge(r.statut) }], d.teachers)}</div>
  <div class="card"><h3>${t('classes')} (${d.classes.length})</h3>${table([{ h: 'class_name', f: r => esc(r.nom) }, { h: 'level', f: r => esc(tr(r.cycle) + ' ' + r.niveau) }, { h: 'teacher', f: r => esc(r.enseignant || '—') }, { h: 'nb_students', f: r => r.nb_eleves }], d.classes)}</div>
  <div class="card"><h3>${t('n_students')} (${d.students.length})</h3>${table([{ h: 'code', f: r => esc(r.code_lumetra) }, { h: 'name', f: r => `<b>${esc(r.prenom)} ${esc(r.nom)}</b>` }, { h: 'level', f: r => esc(tr(r.cycle) + ' ' + r.niveau) }, { h: 'class', f: r => esc(r.classe || '—') }], d.students, r => `#/students/${r.id}`)}</div>
  <div class="card"><h3>${t('activity_log')}</h3>${table([{ h: 'date', f: r => fmtT(r.cree_le) }, { h: 'user', f: r => esc(r.nom) }, { h: 'action', f: r => esc(nice(r.action)) }, { h: 'object', f: r => esc(r.objet || '') }], d.activity)}</div>`;
}

const usersV = el => listView(el, {
  title: 'n_users', res: 'users', add: { l: 'add_user', fn: () => userForm() },
  filters: [{ k: 'q', l: 'search' }, { k: 'role', l: 'role', opts: () => statO(['super_admin', 'admin', 'direction', 'enseignant', 'eleve']) }, { k: 'statut', l: 'status', opts: () => statO(['actif', 'suspendu', 'en_attente']) }],
  cols: [{ h: 'name', f: r => `<b>${esc(r.nom)}</b>` }, { h: 'email', f: r => esc(r.email) }, { h: 'role', f: r => esc(tr(r.role)) }, { h: 'school', f: r => esc(r.ecole || '—') },
    { h: 'status', f: r => badge(r.statut) }, { h: 'last_login', f: r => r.derniere_connexion ? fmtT(r.derniere_connexion) : t('never') },
    { h: '', f: r => `<div class="ra">${btn('user-edit', r.id, 'edit')}${btn('user-reset', r.id, 'key')}${r.id != ME.id ? btn('user-toggle', r.id, r.statut === 'actif' ? 'off' : 'on') : ''}</div>` }],
});

const studentsV = el => listView(el, {
  title: 'n_students', res: 'students', add: { l: 'add_student', fn: () => studentForm() }, href: r => `#/students/${r.id}`, csv: true, extra: `<button class="btn ghost" data-act="cards-all">🪪 ${t('card_print_all')}</button>`,
  filters: [{ k: 'q', l: 'search' }, ...(SUPER ? [{ k: 'etab', l: 'school', opts: schoolO }, { k: 'wilaya', l: 'wilaya', opts: () => L.wilayas.map(w => [w, w]) }] : []),
    { k: 'cycle', l: 'cycle', opts: cycO }, { k: 'niveau', l: 'level', opts: lvlO }, { k: 'classe', l: 'class', opts: () => classO().slice(1) }, { k: 'annee', l: 'year', opts: yearO },
    { k: 'statut', l: 'status', opts: () => statO(['actif', 'transfere', 'interrompu']) }],
  cols: [{ h: 'code', f: r => esc(r.code_lumetra) }, { h: 'name', f: r => `<b>${esc(r.prenom)} ${esc(r.nom)}</b>` }, { h: 'school', f: r => esc(r.ecole) }, { h: 'level', f: r => esc(tr(r.cycle) + ' ' + r.niveau) },
    { h: 'class', f: r => esc(r.classe || '—') }, { h: 'year', f: r => esc(r.annee_scolaire) }, { h: 'status', f: r => badge(r.statut) },
    { h: '', f: r => `<div class="ra">${btn('student-card', r.id, 'card')}${btn('student-edit', r.id, 'edit')}${btn('student-archive', r.id, 'del')}</div>` }],
});

async function studentDetail(el, id) {
  const d = await api('students', { q: { id } }), s = d.student;
  ROWS.students = { [s.id]: { ...s, etablissement_id: s.etab_id } };
  const avg = d.exercises.length ? (d.exercises.reduce((a, e) => a + +e.note, 0) / d.exercises.length) : null;
  const weak = d.subjects.filter(x => +x.avg < 50);
  const feedback = d.exercises.filter(e => e.commentaire);
  el.innerHTML = `<div class="ph"><h2><a href="#/students" class="back">‹</a> ${esc(s.prenom)} ${esc(s.nom)} ${badge(s.statut)}</h2><div class="pa"><button class="btn ghost" onclick="window.print()">🖨 ${t('print')}</button><a class="btn ghost" href="#/cards?eleve=${s.id}">🪪 ${t('student_card')}</a>${btn('student-edit', s.id, 'edit', 'btn ghost')}</div></div>
  <p class="notice">🔒 ${t('privacy_note')}</p>
  <div class="grid2"><div class="card"><h3>1. ${t('personal_info')}</h3><dl class="kv"><dt>${t('code')}</dt><dd>${esc(s.code_lumetra)}</dd><dt>${t('birth_date')}</dt><dd>${fmt(s.date_naissance)}</dd><dt>${t('sex')}</dt><dd>${s.sexe ? t('sex_' + s.sexe.toLowerCase()) : '—'}</dd><dt>${t('created')}</dt><dd>${fmt(s.cree_le)}</dd></dl></div>
  <div class="card"><h3>2. ${t('academic_info')}</h3><dl class="kv"><dt>${t('school')}</dt><dd>${esc(s.ecole)} (${esc(s.wilaya || '')})</dd><dt>${t('level')}</dt><dd>${esc(tr(s.cycle))} ${s.niveau}</dd><dt>${t('class')}</dt><dd>${esc(s.classe || '—')}</dd><dt>${t('teacher')}</dt><dd>${esc(s.enseignant || '—')}</dd><dt>${t('year')}</dt><dd>${esc(s.annee_scolaire)}</dd><dt>${t('avg_score')}</dt><dd><b style="color:${avg == null ? '' : sc(avg)}">${avg == null ? '—' : avg.toFixed(1) + '%'}</b></dd></dl></div></div>
  <div class="card"><h3>3. ${t('school_history')}</h3><ol class="tl">${d.school_history.map(h => `<li><b>${esc(h.annee_scolaire)}</b> — ${esc(h.ecole)} <span class="muted">(${esc(h.wilaya || '')})</span> · ${esc(tr(h.cycle))} ${h.niveau} ${badge(h.statut)}</li>`).join('')}</ol></div>
  <div class="grid2"><div class="card"><h3>4. ${t('academic_history')}</h3>${table([{ h: 'year', f: r => esc(r.annee) }, { h: 'avg_score', f: r => `<b style="color:${sc(+r.avg)}">${r.avg}%</b>` }, { h: 'evaluations', f: r => r.n }], d.academic_history)}</div>
  <div class="card"><h3>5. ${t('subject_perf')}</h3>${bars(d.subjects.map(x => ({ l: tr(x.matiere), v: x.avg + '%', p: +x.avg, c: sc(+x.avg) })))}</div></div>
  <div class="grid2"><div class="card"><h3>6. ${t('skills_dev')}</h3>${d.skills.length ? lineChart(d.skills.map(x => x.ym), [{ data: d.skills.map(x => +x.n), color: '#8B1A2F' }]) : `<p class="muted">${t('no_data')}</p>`}</div>
  <div class="card"><h3>7. ${t('difficulties')}</h3>${weak.length || d.ai.length ? `<div class="tags">${weak.map(x => `<span class="tag bad">${esc(tr(x.matiere))} · ${x.avg}%</span>`).join('')}${d.ai.map(x => `<span class="tag">${esc(tr(x.type + '_d'))} · ${x.n}</span>`).join('')}</div>` : `<p class="muted">${t('no_difficulty')}</p>`}</div></div>
  <div class="card"><h3>8. ${t('exercises_history')}</h3>${table([{ h: 'date', f: r => fmt(r.cree_le) }, { h: 'subject', f: r => esc(tr(r.matiere)) }, { h: 'score', f: r => `<b style="color:${sc(+r.note)}">${r.note}</b>` }, { h: 'teacher', f: r => esc(r.enseignant) }], d.exercises)}</div>
  <div class="card"><h3>9. ${t('teacher_feedback')}</h3>${feedback.length ? feedback.slice(0, 12).map(f => `<blockquote>“${esc(f.commentaire)}”<small>${esc(f.enseignant)} · ${fmt(f.cree_le)} · ${esc(tr(f.matiere))}</small></blockquote>`).join('') : `<p class="muted">${t('no_data')}</p>`}</div>`;
}

const teachersV = el => listView(el, {
  title: 'n_teachers', res: 'teachers', add: { l: 'add_teacher', fn: () => teacherForm() },
  filters: [{ k: 'q', l: 'search' }, ...(SUPER ? [{ k: 'etab', l: 'school', opts: schoolO }] : []), { k: 'statut', l: 'status', opts: () => statO(['actif', 'suspendu', 'en_attente']) }],
  cols: [{ h: 'name', f: r => `<b>${esc(r.nom)}</b><small class="muted db">${esc(r.email)}</small>` }, { h: 'specialty', f: r => esc(r.specialite || '—') }, { h: 'school', f: r => esc(r.ecole || '—') },
    { h: 'classes', f: r => esc(r.classes || '—') }, { h: 'nb_students', f: r => r.nb_eleves }, { h: 'evaluations', f: r => r.nb_eval }, { h: 'status', f: r => badge(r.statut) }, { h: 'joined', f: r => fmt(r.cree_le) },
    { h: '', f: r => `<div class="ra">${btn('teacher-edit', r.id, 'edit')}${btn('teacher-toggle', r.id, r.statut === 'actif' ? 'off' : r.statut === 'en_attente' ? 'ok' : 'on')}</div>` }],
});

async function structureV(el) {
  const d = await api('structure');
  el.innerHTML = `<div class="ph"><h2>${t('n_structure')}</h2></div>
  <div class="card"><div class="ch"><h3>${t('levels')}</h3>${SUPER ? `<button class="btn sm" data-act="level-add">＋ ${t('add_level')}</button>` : ''}</div>
    ${CYC.map(c => `<div class="lvrow"><b>${t(c)}</b><div class="chips">${d.levels.filter(l => l.cycle === c).map(l => `<button class="chip lv" ${SUPER ? `data-act="level-edit" data-id="${l.id}"` : ''} title="${esc(l.libelle)}">${esc(l.code)}</button>`).join('')}</div></div>`).join('')}</div>
  <div class="grid2"><div class="card"><div class="ch"><h3>${t('academic_years')}</h3>${SUPER ? `<button class="btn sm" data-act="q-year">＋ ${t('create_year')}</button>` : ''}</div>
    ${table([{ h: 'year', f: r => `<b>${esc(r.libelle)}</b>` }, { h: 'start_date', f: r => fmt(r.date_debut) }, { h: 'end_date', f: r => fmt(r.date_fin) }, { h: 'current', f: r => r.courante == 1 ? badge('actif') : (SUPER ? `<button class="mini" data-act="year-current" data-id="${r.id}">${t('set_current')}</button>` : '') }], d.years)}</div>
  <div class="card"><h3>${t('promote')}</h3><p class="muted">${t('promote_desc')}</p><div class="fg"><label><span>${t('from_year')}</span><select id="py1">${d.years.map(y => `<option>${esc(y.libelle)}</option>`).join('')}</select></label><label><span>${t('to_year')}</span><select id="py2">${[...d.years].reverse().map(y => `<option>${esc(y.libelle)}</option>`).join('')}</select></label></div><button class="btn" id="promo">⇪ ${t('promote')}</button></div></div>
  <div class="card"><div class="ch"><h3>${t('classes')}</h3><button class="btn sm" data-act="class-add">＋ ${t('add_class')}</button></div>
    ${table([{ h: 'class_name', f: r => `<b>${esc(r.nom)}</b>` }, { h: 'school', f: r => esc(r.ecole) }, { h: 'level', f: r => esc(tr(r.cycle) + ' ' + r.niveau) }, { h: 'teacher', f: r => esc(r.enseignant || '—') }, { h: 'nb_students', f: r => r.nb_eleves },
      { h: '', f: r => `<div class="ra">${btn('class-edit', r.id, 'edit')}${btn('class-del', r.id, 'del')}</div>` }], d.classes)}</div>`;
  ROWS.classes = Object.fromEntries(d.classes.map(c => [c.id, c])); ROWS.levels = Object.fromEntries(d.levels.map(l => [l.id, l]));
  $('#promo', el).onclick = async () => {
    const f = $('#py1', el).value, to = $('#py2', el).value;
    if (f === to || !confirm(`${t('promote')}: ${f} → ${to}\n${t('confirm')}`)) return;
    const r = await send('promote', 'POST', { from: f, to }); toast(`${t('promoted_n')}: ${r.promoted} / ${r.total}`); route();
  };
}

const SUB = { id: null, cycle: 'moyen' };
async function subjectsV(el) {
  const subs = await api('subjects'); ROWS.subjects = Object.fromEntries(subs.map(s => [s.id, s]));
  if (!SUB.id || !subs.find(s => s.id == SUB.id)) SUB.id = (subs[0] || {}).id;
  const cur = subs.find(s => s.id == SUB.id), courses = cur ? await api('courses', { q: { matiere_id: cur.id, cycle: SUB.cycle } }) : [];
  ROWS.courses = Object.fromEntries(courses.map(c => [c.id, c]));
  const row = c => `<div class="crs ${c.statut}"><span class="tp ${c.type}">${esc(tr(c.type))}</span><b>${esc(c.titre)}</b>${c.fichier ? `<a href="uploads/${esc(c.fichier)}" target="_blank" rel="noopener">📎 ${esc(c.fichier_nom || '')}</a>` : ''}${c.statut === 'archive' ? badge('archive') : ''}${SUPER ? `<span class="ca">${btn('course-edit', c.id, 'edit')}${btn('course-del', c.id, 'del')}</span>` : ''}</div>${c.objectifs ? `<small class="muted obj">${esc(c.objectifs)}</small>` : ''}`;
  el.innerHTML = `<div class="ph"><h2>${t('n_subjects')}</h2>${SUPER ? `<button class="btn" data-act="q-subject">＋ ${t('add_subject')}</button>` : ''}</div>
  <div class="split"><div class="card"><h3>${t('subjects')}</h3>${subs.map(s => `<div class="li ${s.id == SUB.id ? 'on' : ''}" data-sel="${s.id}"><span>${esc(sn(s))} ${s.statut === 'archive' ? badge('archive') : ''}</span><small>${s.nb_cours}</small>${SUPER ? btn('subject-edit', s.id, 'edit') : ''}</div>`).join('')}</div>
  <div class="card grow"><div class="ch"><h3>${esc(cur ? sn(cur) : '')}</h3><div class="chips">${CYC.map(c => `<button class="chip ${c === SUB.cycle ? 'on' : ''}" data-cy="${c}">${t(c)}</button>`).join('')}</div>${SUPER && cur ? `<button class="btn sm" data-act="course-add">＋ ${t('add_lesson')}</button>` : ''}</div>
  ${L.levels.filter(l => l.cycle === SUB.cycle).map(l => { const cs = courses.filter(c => c.niveau == l.numero); return `<div class="lvl"><div class="lc">${esc(l.code)}</div><div class="lb">${cs.length ? cs.map(row).join('') : `<span class="muted">${t('no_data')}</span>`}</div></div>`; }).join('')}</div></div>`;
  el.onclick = e => { const s = e.target.closest('[data-sel]'), c = e.target.closest('[data-cy]'); if (e.target.closest('[data-act]')) return; if (s) { SUB.id = s.dataset.sel; subjectsV(el); } else if (c) { SUB.cycle = c.dataset.cy; subjectsV(el); } };
}

async function aiV(el) {
  const d = await api('ai'), C = { grammar: '#8B1A2F', reading: '#4F7CC4', writing: '#E8A21A', vocabulary: '#2E9B54' };
  const mx = Math.max(1, ...d.analysis.map(a => +a.n)), V = Object.fromEntries(d.validation.map(v => [v.statut, +v.n]));
  const vi = [{ l: t('accepted'), v: V.acceptee || 0, c: '#2E9B54' }, { l: t('modified'), v: V.modifiee || 0, c: '#E8A21A' }, { l: t('refused'), v: V.refusee || 0, c: '#C62D3F' }, { l: t('pending_review'), v: V.en_attente || 0, c: '#4F7CC4' }];
  el.innerHTML = `<div class="ph"><h2>${t('n_ai')}</h2></div><p class="notice">ℹ️ ${t('ai_note')}</p>
  <div class="grid2"><div class="card"><h3>A. ${t('learning_analysis')}</h3>${bars(d.analysis.map(a => ({ l: tr(a.type + '_d'), v: a.n, p: 100 * a.n / mx, c: C[a.type] })))}</div>
  <div class="card"><h3>C. ${t('teacher_validation')}</h3><div class="dn">${donut(vi)}${legend(vi)}</div></div></div>
  <div class="card"><h3>B. ${t('ai_recs')}</h3>${table([{ h: 'date', f: r => fmt(r.cree_le) }, { h: 'student', f: r => esc(r.prenom + ' ' + r.nom) }, { h: 'type', f: r => esc(tr(r.type + '_d')) }, { h: 'title', f: r => esc(r.titre) }, { h: 'status', f: r => badge(r.statut) }], d.recs)}</div>
  <div class="card"><h3>D. ${t('ai_perf')}</h3><div class="grid4 sm"><div class="stat"><b>${d.perf.total}</b><small>${t('suggestions')}</small></div><div class="stat"><b>${d.perf.errors}</b><small>${t('tech_errors')}</small></div><div class="stat"><b>$${d.perf.cost}</b><small>${t('total_cost')}</small></div><div class="stat"><b>$${d.perf.avg_cost}</b><small>${t('avg_cost')}</small></div></div>${lineChart(d.months, [{ data: d.cost, color: '#8B1A2F' }])}</div>`;
}

let REP = 'performance';
async function reportsV(el) {
  const types = ['performance', 'progress', 'subjects', 'schools', 'teachers', 'completion', 'difficulties'];
  el.innerHTML = `<div class="ph"><h2>${t('n_reports')}</h2><div class="pa"><a class="btn ghost" id="rx">⬇ ${t('export_csv')}</a><button class="btn ghost" onclick="window.print()">🖨 PDF</button></div></div>
  <div class="card"><div class="filters"><select id="rt">${types.map(x => `<option value="${x}" ${x === REP ? 'selected' : ''}>${esc(t('r_' + x))}</option>`).join('')}</select></div><div id="rb"></div></div>`;
  const load = async () => {
    const d = await api('reports', { q: { type: REP } });
    $('#rb', el).innerHTML = `<h3 class="rt">${esc(t('r_' + REP))}</h3>` + table(d.cols.map(c => ({ h: 'c_' + c, f: r => esc(r[c] ?? '—') })), d.rows);
    $('#rx', el).href = 'api.php?' + new URLSearchParams({ r: 'reports', type: REP, format: 'csv' });
  };
  $('#rt', el).onchange = e => { REP = e.target.value; load(); };
  await load();
}

const notifsV = el => listView(el, {
  title: 'n_notifications', res: 'notifications', add: { l: 'new_notification', fn: notifForm }, filters: [],
  cols: [{ h: 'title', f: r => `<b>${esc(r.titre)}</b><small class="muted db">${esc(r.message)}</small>` }, { h: 'target', f: r => esc(t('t_' + r.cible)) },
    { h: 'status', f: r => badge(r.statut) }, { h: 'date', f: r => fmtT(r.statut === 'planifiee' ? r.planifiee_le : r.envoyee_le) }, { h: 'recipients', f: r => r.destinataires },
    { h: 'read', f: r => r.destinataires > 0 ? `<div class="bt sm"><i style="width:${100 * r.lus / r.destinataires}%"></i></div><small>${r.lus}/${r.destinataires}</small>` : '—' },
    { h: '', f: r => r.statut === 'planifiee' ? btn('notif-del', r.id, 'del') : '' }],
});

async function settingsV(el) {
  const s = await api('settings'), ro = SUPER ? '' : 'disabled';
  const PERM = [['perm_schools', '✓', '—'], ['perm_users', '✓', '✓*'], ['perm_students', '✓', '✓*'], ['perm_teachers', '✓', '✓*'], ['perm_curriculum', '✓', '👁'], ['perm_ai', '✓', '✓*'], ['perm_reports', '✓', '✓*'], ['perm_notif', '✓', '✓*'], ['perm_settings', '✓', '—'], ['perm_audit', '✓', '✓*']];
  const inp = (k, type = 'text') => `<label><span>${t(k)}</span><input name="${k}" type="${type}" value="${esc(s[k] || '')}" ${ro}></label>`;
  el.innerHTML = `<div class="ph"><h2>${t('n_settings')}</h2></div>
  <div class="grid2"><div class="card"><h3>${t('platform_info')}</h3><form id="sf" class="fg">${inp('platform_name')}${inp('languages')}
    <label><span>${t('default_lang')}</span><select name="default_lang" ${ro}>${['en', 'fr', 'ar'].map(c => `<option value="${c}" ${s.default_lang === c ? 'selected' : ''}>${{ en: 'English', fr: 'Français', ar: 'العربية' }[c]}</option>`).join('')}</select></label>
    <label><span>${t('current_year')}</span><input value="${esc(s.current_year || '')}" disabled></label>
    <h3 class="full">${t('security')}</h3>${inp('session_minutes', 'number')}${inp('password_min', 'number')}${inp('max_attempts', 'number')}
    ${SUPER ? `<div class="mf full"><button class="btn">${t('save')}</button></div>` : `<p class="muted full">${t('super_only')}</p>`}</form></div>
  <div class="card"><h3>${t('permissions')}</h3>${table([{ h: 'perm', f: r => esc(t(r[0])) }, { h: 'super_admin', f: r => r[1] }, { h: 'admin', f: r => r[2] }], PERM)}<small class="muted">${t('perm_legend')}</small>
    <h3 class="sp">${t('privacy')}</h3><p class="muted">${t('privacy_note')}</p>
    <h3 class="sp">${t('backup')}</h3>${SUPER ? `<a class="btn ghost" href="api.php?r=backup">⬇ ${t('download_backup')}</a>` : `<p class="muted">${t('super_only')}</p>`}
    <h3 class="sp">${t('change_password')}</h3><button class="btn ghost" data-act="pwd">🔑 ${t('change_password')}</button></div></div>`;
  if (SUPER) $('#sf', el).onsubmit = async e => { e.preventDefault(); await send('settings', 'PUT', Object.fromEntries(new FormData(e.target))); toast(t('saved')); };
}

const auditV = el => listView(el, {
  title: 'n_audit', res: 'audit', csv: SUPER,
  filters: [{ k: 'q', l: 'search' }, { k: 'resultat', l: 'result', opts: [['ok', 'OK'], ['echec', t('failed')]] }],
  cols: [{ h: 'date', f: r => fmtT(r.cree_le) }, { h: 'user', f: r => esc(r.user_nom || '—') }, { h: 'action', f: r => esc(nice(r.action)) }, { h: 'object', f: r => esc(r.objet || '') },
    { h: 'result', f: r => r.resultat === 'ok' ? '<span class="bd actif">OK</span>' : `<span class="bd suspendu">${t('failed')}</span>` }, { h: 'ip', f: r => esc(r.ip || '') }],
});

// ---------- cartes d'étudiant (QR code) ----------
async function cardsV(el) {
  const q = Object.fromEntries(new URLSearchParams(location.hash.split('?')[1] || '')), list = await api('cards', { q });
  Card.page(el, list, { title: q.eleve ? t('student_card') : t('student_cards'), back: q.eleve ? '#/students/' + q.eleve : '#/students', reload: () => cardsV(el),
    onRegen: id => send('cards', 'POST', null, { id, a: 'regen' }), onPhoto: (id, file) => { const fd = new FormData(); fd.append('photo', file); return api('cards', { method: 'POST', q: { id, a: 'photo' }, form: fd }); } });
}

// ---------- actions (clics sur les boutons) ----------
const confirmDo = async fn => { if (confirm(t('confirm'))) { try { await fn(); toast(t('saved')); route(); } catch (e) { /* notifié */ } } };
const ACT = {
  'q-school': () => schoolForm(), 'q-student': () => studentForm(), 'q-teacher': () => teacherForm(), 'q-year': yearForm, 'q-subject': () => subjectForm(), pwd: pwdForm,
  'school-edit': d => schoolForm(ROWS.schools[d.id]),
  'school-toggle': d => confirmDo(() => send('schools', 'POST', null, { id: d.id, a: ROWS.schools[d.id].statut === 'actif' ? 'suspend' : 'activate' })),
  'user-edit': d => userForm(ROWS.users[d.id]),
  'user-reset': async d => { if (!confirm(t('confirm'))) return; const r = await send('users', 'POST', null, { id: d.id, a: 'reset' }); modal(t('temp_pwd'), `<p class="muted">${t('temp_pwd_note')}</p><div class="tmp">${esc(r.temp)}</div>`); },
  'user-toggle': d => { const r = ROWS.users[d.id]; confirmDo(() => send('users', 'PUT', { ...r, statut: r.statut === 'actif' ? 'suspendu' : 'actif' }, { id: d.id })); },
  'student-edit': d => studentForm(ROWS.students[d.id]), 'student-card': d => { location.hash = '#/cards?eleve=' + d.id; }, 'cards-all': () => { location.hash = '#/cards?' + new URLSearchParams(window.STF || {}); }, 'student-archive': d => confirmDo(() => send('students', 'POST', null, { id: d.id, a: 'archive' })),
  'teacher-edit': d => teacherForm(ROWS.teachers[d.id]),
  'teacher-toggle': d => confirmDo(() => send('teachers', 'POST', { statut: ROWS.teachers[d.id].statut === 'actif' ? 'suspendu' : 'actif' }, { id: d.id, a: 'status' })),
  'level-add': () => levelForm(), 'level-edit': d => levelForm(ROWS.levels[d.id]), 'year-current': d => confirmDo(() => send('years', 'POST', null, { id: d.id, a: 'current' })),
  'class-add': () => classForm(), 'class-edit': d => classForm(ROWS.classes[d.id]), 'class-del': d => confirmDo(() => send('classes', 'DELETE', null, { id: d.id })),
  'subject-edit': d => subjectForm(ROWS.subjects[d.id]), 'course-add': () => courseForm(), 'course-edit': d => courseForm(ROWS.courses[d.id]),
  'course-del': d => confirmDo(() => send('courses', 'DELETE', null, { id: d.id })), 'notif-del': d => confirmDo(() => send('notifications', 'DELETE', null, { id: d.id })),
  burger: () => document.body.classList.toggle('nav-open'),
  logout: () => {},   // géré dans le gestionnaire de clics global
};

// ---------- coquille (menu, barre du haut) & routeur ----------
const NAV = [['dashboard', '📊'], ['schools', '🏫'], ['users', '👥'], ['students', '🎓'], ['teachers', '👩‍🏫'], ['structure', '🧭'], ['subjects', '📚'], ['ai', '🤖'], ['reports', '📈'], ['notifications', '🔔'], ['settings', '⚙️'], ['audit', '🧾']];
function shell() {
  $('#app').innerHTML = `<div class="app"><aside class="side"><div class="brand">🎓 <b>LUMETRA</b><small>ADMIN</small></div><div class="mm">${t('main_menu')}</div>
  <nav class="nav">${NAV.map(([k, i]) => `<a href="#/${k}" data-k="${k}"><span>${i}</span>${esc(t('n_' + k))}</a>`).join('')}</nav><button class="btn ghost out" data-act="logout">⎋ ${t('logout')}</button></aside>
  <div class="col"><header class="top"><button class="burger" data-act="burger">☰</button><div class="search"><input id="gs" placeholder="${esc(t('search_all'))}" autocomplete="off"><div id="sr" class="dd"></div></div>
  <select id="lg">${['en', 'fr', 'ar'].map(c => `<option value="${c}" ${LANG === c ? 'selected' : ''}>${{ en: 'English', fr: 'Français', ar: 'العربية' }[c]}</option>`).join('')}</select>
  <div class="dwrap"><button class="icon" id="bell">🔔<i id="bc" hidden></i></button><div class="dd" id="bd"></div></div>
  <div class="dwrap"><button class="prof" id="pf"><span class="av">${esc((ME.nom || 'A')[0])}</span><span class="pn">${esc(ME.nom)}<small>${esc(tr(ME.role))}</small></span></button><div class="dd" id="pd"><a data-act="pwd">🔑 ${t('change_password')}</a><a data-act="logout">⎋ ${t('logout')}</a></div></div></header>
  <main id="main"></main></div></div>`;
  $('#lg').onchange = e => { setLang(e.target.value); shell(); route(); refreshAlerts(); };
  let tm; $('#gs').oninput = e => { clearTimeout(tm); tm = setTimeout(async () => {
    const q = e.target.value.trim(), box = $('#sr'); if (q.length < 2) { box.classList.remove('on'); return; }
    const r = await api('search', { q: { q } });
    const items = [...r.students.map(x => [`#/students/${x.id}`, '🎓 ' + x.prenom + ' ' + x.nom, x.code_lumetra]), ...r.teachers.map(x => ['#/teachers', '👩‍🏫 ' + x.nom, x.email]), ...r.schools.map(x => [`#/schools/${x.id}`, '🏫 ' + x.nom, x.wilaya || ''])];
    box.innerHTML = items.length ? items.map(i => `<a href="${esc(i[0])}"><b>${esc(i[1])}</b><small>${esc(i[2])}</small></a>`).join('') : `<p class="muted">${t('no_data')}</p>`; box.classList.add('on');
  }, 250); };
  $('#bell').onclick = async e => { e.stopPropagation(); const a = await api('alerts'), box = $('#bd'); const it = [[a.pending_teachers, 'pending_teachers', '#/teachers'], [a.pending_transfers, 'pending_transfers', '#/students'], [a.failed_logins, 'failed_logins', '#/audit']].filter(x => x[0] > 0);
    box.innerHTML = it.length ? it.map(x => `<a href="${x[2]}"><b>${x[0]}</b> ${t(x[1])}</a>`).join('') : `<p class="muted">${t('no_alerts')}</p>`; box.classList.toggle('on'); };
  $('#pf').onclick = e => { e.stopPropagation(); $('#pd').classList.toggle('on'); };
}
async function refreshAlerts() { try { const a = await api('alerts'), n = a.pending_teachers + a.pending_transfers + a.failed_logins; const b = $('#bc'); if (b) { b.hidden = !n; b.textContent = n; } } catch (e) { } }

function route() {
  const [name, id] = ((location.hash.replace(/^#\/?/, '') || 'dashboard').split('?')[0]).split('/');
  const map = { dashboard, schools: id ? schoolDetail : schoolsV, users: usersV, students: id ? studentDetail : studentsV, teachers: teachersV, structure: structureV, subjects: subjectsV, ai: aiV, reports: reportsV, notifications: notifsV, settings: settingsV, audit: auditV, cards: cardsV };
  const k = map[name] ? name : 'dashboard';
  $$('.nav a').forEach(a => a.classList.toggle('on', a.dataset.k === k));
  document.body.classList.remove('nav-open');
  const box = document.createElement('div'); box.className = 'view'; $('#main').replaceChildren(box);
  box.innerHTML = `<p class="muted">${t('loading')}</p>`;
  Promise.resolve(map[k](box, id)).catch(e => { box.innerHTML = `<p class="err">${esc(tr((e && e.error) || 'server'))}</p>`; });
}

document.addEventListener('click', async e => {
  const a = e.target.closest('[data-act]');
  if (a && ACT[a.dataset.act]) {
    if (a.dataset.act === 'logout') { await fetch('auth.php?a=logout', { method: 'POST', headers: { 'X-CSRF': BOOT.csrf } }); location.href = 'login.php'; return; }
    ACT[a.dataset.act](a.dataset); return;
  }
  const r = e.target.closest('tr[data-href]'); if (r && !e.target.closest('button,a')) location.hash = r.dataset.href;
  if (!e.target.closest('.dwrap,.search')) $$('.dd.on').forEach(d => d.classList.remove('on'));
});
window.addEventListener('hashchange', route);
(async () => { await loadL(); shell(); route(); refreshAlerts(); })();
