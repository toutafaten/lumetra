'use strict';
/* Lumetra – espace Élève (SPA) : tableau de bord, profil, parcours, matières & compétences, exercices,
   progression, portfolio, notifications, paramètres. Lecture seule sur les résultats officiels. */
const BOOT = window.BOOT, ME = BOOT.user;
const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = d => d ? String(d).slice(0, 10) : '—', fmtT = d => d ? String(d).slice(0, 16).replace('T', ' ') : '—';
const nice = s => String(s).replace(/_/g, ' ').replace(/^./, c => c.toUpperCase()), tr = k => (I[k] ? t(k) : nice(k));
const fill = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k] ?? '');
const sc = n => n == null ? '#bbb' : n >= 70 ? '#2E9B54' : n >= 50 ? '#E8A21A' : '#C62D3F';
const CYC = ['primaire', 'moyen', 'secondaire'], PRE = { primaire: 'P', moyen: 'M', secondaire: 'S' }, CYN = { primaire: 5, moyen: 4, secondaire: 3 };
const EMO = { english: '🇬🇧', math: '🧮', french: '🇫🇷', science: '⚛️', arabic: 'ع' };
const BDG = { first_steps: '👣', star_90: '⭐', perfect: '💯', steady_10: '🔥', steady_25: '🏆', rising: '📈', allround: '🏅', top_avg: '🎓', ex_1: '✅', ex_5: '🎯', streak_3: '🔥', streak_7: '⚡', streak_14: '🌟', portfolio: '🗂️', best_subject: '👑' };
let L = {}, ROWS = {};
const lvl = p => p && p.cycle ? `${PRE[p.cycle]}${p.niveau}` : '—';
const sn = s => s ? (s['nom_' + LANG] || s.nom_en) : '';
const subj = id => (L.subjects || []).find(s => s.id == id);

function toast(m, bad) { const d = document.createElement('div'); d.className = 'toast' + (bad ? ' bad' : ''); d.textContent = m; document.body.appendChild(d); setTimeout(() => d.remove(), 3500); }
async function api(r, o = {}) {
  const u = new URL('api.php', location.href); u.searchParams.set('r', r);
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
const loadL = async () => { L = await api('lookups'); };

// ---------- composants ----------
const badge = s => `<span class="bd ${esc(s)}">${esc(tr(s))}</span>`;
const bar = (items) => items.length ? items.map(i => `<div class="bar"><span>${esc(i.l)}</span><div class="bt"><i style="width:${Math.max(2, Math.min(100, i.p))}%;background:${i.c || 'var(--p)'}"></i></div><b>${esc(i.v)}</b></div>`).join('') : `<p class="muted">${t('no_data')}</p>`;
const skillBars = o => bar(Object.entries(o).filter(([, v]) => v != null).map(([k, v]) => ({ l: tr(k), v: v + '%', p: v, c: sc(v) })));
const tags = (arr, cls = '') => arr.length ? `<div class="tags">${arr.map(k => `<span class="tag ${cls}">${esc(tr(k))}</span>`).join('')}</div>` : `<span class="muted">—</span>`;
const trend = d => d == null ? '' : `<span class="trend ${d >= 0 ? 'up' : 'down'}" style="font-weight:700;color:${d >= 0 ? '#2E9B54' : '#C62D3F'}">${d >= 0 ? '▲' : '▼'} ${Math.abs(d)}</span>`;
function ring(v, label = '') { const C = 251.3, p = Math.max(0, Math.min(100, v || 0)) * C / 100; return `<div class="ringbox"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="none" stroke="#f3e6e9" stroke-width="10"/><circle class="rf" cx="50" cy="50" r="40" fill="none" stroke="${sc(v)}" stroke-width="10" stroke-linecap="round" stroke-dasharray="${p} ${C}"/></svg><div class="rv"><div><span data-count="${v ?? 0}">0</span>%<small style="display:block;color:#7a6a6e;font-weight:600">${esc(label)}</small></div></div></div>`; }
function spark(data) { const d = data.filter(v => v != null); if (d.length < 2) return ''; const W = 200, H = 46, mx = Math.max(...d), mn = Math.min(...d), r = (mx - mn) || 1; const pts = d.map((v, i) => `${i * W / (d.length - 1)},${H - 4 - (H - 8) * (v - mn) / r}`).join(' '); return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><polyline points="${pts}" fill="none" stroke="#8B1A2F" stroke-width="2.5" stroke-linecap="round"/></svg>`; }
function lineChart(labels, series) {
  const W = 640, H = 230, P = 34, max = 100, x = i => P + (W - 2 * P) * (labels.length < 2 ? .5 : i / (labels.length - 1)), y = v => H - P - (H - 2 * P) * v / max; let g = '';
  for (let i = 0; i <= 4; i++) { const v = max * i / 4; g += `<line x1="${P}" x2="${W - P}" y1="${y(v)}" y2="${y(v)}" stroke="#f0d9de"/><text x="${P - 6}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="#7a6a6e">${Math.round(v)}</text>`; }
  g += labels.map((l, i) => `<text x="${x(i)}" y="${H - 8}" text-anchor="middle" font-size="11" fill="#7a6a6e">${esc(l)}</text>`).join('');
  series.forEach(s => { const pts = s.data.map((v, i) => v == null ? null : [x(i), y(v), v]).filter(Boolean); g += `<polyline points="${pts.map(p => p[0] + ',' + p[1]).join(' ')}" fill="none" stroke="${s.color}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="1200" stroke-dashoffset="1200"><animate attributeName="stroke-dashoffset" from="1200" to="0" dur="1.4s" fill="freeze"/></polyline>` + pts.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="4.5" fill="#fff" stroke="${s.color}" stroke-width="2"><title>${p[2]}</title></circle><text x="${p[0]}" y="${p[1] - 9}" text-anchor="middle" font-size="10.5" font-weight="700" fill="${s.color}">${p[2]}</text>`).join(''); });
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" dir="ltr">${g}</svg>`;
}
const heat = v => v == null ? '#f3eef0' : v < 50 ? '#f7c3ca' : v < 70 ? '#fbe2a8' : v < 85 ? '#cfeed8' : '#8fdcc0';
function table(cols, rows, href) { return `<div class="tw"><table><thead><tr>${cols.map(c => `<th>${c.h ? esc(tr(c.h)) : ''}</th>`).join('')}</tr></thead><tbody>${rows.length ? rows.map(r => `<tr ${href ? `class="lnk" data-href="${esc(href(r))}"` : ''}>${cols.map(c => `<td>${c.f(r)}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${cols.length}" class="empty">${t('no_data')}</td></tr>`}</tbody></table></div>`; }
function modal(title, html) { const m = document.createElement('div'); m.className = 'modal'; m.innerHTML = `<div class="box"><div class="mh"><b>${esc(title)}</b><button class="x" data-close>×</button></div>${html}</div>`; m.addEventListener('click', e => { if (e.target === m || e.target.closest('[data-close]')) m.remove(); }); document.body.appendChild(m); return m; }
function counters(el) { $$('[data-count]', el).forEach(n => { const to = parseFloat(n.dataset.count) || 0, t0 = performance.now(); const step = now => { const k = Math.min(1, (now - t0) / 1100); n.textContent = (to * (1 - Math.pow(1 - k, 3))).toFixed(to % 1 ? 1 : 0); if (k < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); }); }
const avatarHtml = (cls = 'av') => `<span class="${cls}">${L.avatar ? `<img src="../uploads/avatars/${esc(L.avatar)}" alt="">` : esc((ME.nom || '?')[0].toUpperCase())}</span>`;

// ---------- vues ----------
async function dashboard(el) {
  const d = await api('dashboard'), p = d.profile, best = d.subjects[0] || {}; ROWS.dash = d;
  const feat = d.subjects.length ? d.subjects[0].id : null, ft = ['quote_1', 'quote_2', 'quote_3'][d.quote];
  el.innerHTML = `<div class="hero"><div class="kpi who" style="flex-direction:row"><span class="avp">${L.avatar ? `<img src="../uploads/avatars/${esc(L.avatar)}" alt="">` : esc((p.prenom || '?')[0])}</span><div><h1>${t('welcome')}, ${esc(p.prenom)}! <span class="bob">👋</span></h1><p class="motto">${t('keep_going')}</p><span class="lvl-chip">⭐ ${t('your_level')}: ${esc(tr(p.cycle))} ${p.niveau} (${lvl(p)})</span></div></div>
    <div class="kpi"><span class="l">🏆 ${t('overall_avg')}</span><b><span data-count="${d.avg ?? 0}">0</span>%</b>${d.delta ? `<span class="up" style="color:${d.delta >= 0 ? '#2E9B54' : '#C62D3F'}">${d.delta >= 0 ? '↑ +' : '↓ '}${d.delta}%</span>` : ''}${spark(d.spark)}</div>
    <div class="kpi"><span class="l">⭐ ${t('achievements')}</span><b><span data-count="${d.badge_total}">0</span></b><a href="#/portfolio">${t('view_all')} →</a></div>
    <div class="kpi"><span class="l"><span class="flame">🔥</span> ${t('streak')}</span><b><span data-count="${d.streak}">0</span> ${t('days')}</b><span class="muted">${d.streak ? t('keep_up') : t('start_today')}</span></div></div>
  <div class="grid2"><div class="card"><div class="ch"><h3>📚 ${t('my_subjects')}</h3><a href="#/subjects">${t('view_all_subjects')} →</a></div><div class="subj">${d.subjects.map((s, i) => `<div class="sj" data-href="#/subjects/${s.id}">${i === 0 ? '<span class="crown">👑</span>' : ''}<div class="em">${EMO[s.code] || '📘'}</div>${esc(sn(s))}<b>${s.avg}%</b><button class="btn sm">${t('view_details')} →</button></div>`).join('') || `<p class="muted">${t('no_data')}</p>`}</div></div>
  <div class="card"><div class="ch"><h3>🧭 ${t('my_journey')}</h3><a href="#/journey">${t('view_journey')} →</a></div><div class="jr">${CYC.map((c, i) => { const ys = d.journey.filter(x => x.cycle === c), st = ys.some(x => x.statut === 'en_cours') ? 'current' : ys.length ? 'done' : 'locked'; return `${i ? '<span class="ar">➜</span>' : ''}<div class="st ${st}"><div class="ci">${{ primaire: '📖', moyen: '🎓', secondaire: '🏫' }[c]}</div><b>${t(c)}</b><small>${PRE[c]}1 – ${PRE[c]}${CYN[c]}</small></div>`; }).join('')}</div><p class="muted" style="text-align:center;margin-bottom:0">⭐ ${t('journey_msg')}</p></div></div>
  <div class="grid2"><div class="card" id="feat"></div><div><div class="card"><h3>⚡ ${t('quick_access')}</h3><div class="qa2"><a href="#/exercises"><span class="ic">🎮</span>${t('do_exercises')}${d.pending ? `<i>${d.pending}</i>` : ''}</a><a href="#/progress"><span class="ic">📊</span>${t('check_progress')}</a><a href="#/portfolio"><span class="ic">🏆</span>${t('view_portfolio')}</a><a href="#/notifications"><span class="ic">🔔</span>${t('n_notifications')}</a></div></div>
  <div class="card"><div class="ch"><h3>🕒 ${t('recent_activity')}</h3></div>${d.recent.length ? `<ul class="act">${d.recent.map(r => `<li><span class="dot"></span><div>${r.k === 'result' ? fill(t('ra_result'), { a: tr(r.a), b: r.b }) : r.k === 'exercise' ? fill(t(r.b === 'corrige' ? 'ra_ex_done' : 'ra_ex_sent'), { a: r.a }) : fill(t('ra_badge'), { a: t('bd_' + r.a) })}<small>${fmtT(r.dt)}</small></div></li>`).join('')}</ul>` : `<p class="muted">${t('no_data')}</p>`}</div></div></div>
  <div class="reco"><span class="ii bob">💡</span><p><b>${t('ai_reco')}</b><br>${d.reco ? fill(t('reco_text'), { s: tr(d.reco.skill), n: sn(subj(d.reco.sid)) }) : t('reco_none')}<br><small>${t('ai_disclaimer')}</small></p><a class="btn" href="#/exercises">${t('start_exercises')} →</a></div>
  <div class="card" style="text-align:center;background:linear-gradient(90deg,#fff,var(--tint))"><b style="color:var(--p);font-size:18px">🏆 ${t('on_track')}, ${esc(p.prenom)}!</b><br><span class="muted">${t(ft)} ✨</span></div>`;
  counters(el);
  if (feat) featured(el, feat);
}
async function featured(el, sid, year) {
  const d = await api('subjects', { q: { id: sid } }), box = $('#feat', el); if (!box) return;
  const hy = d.history, y = year ? hy.find(h => h.annee === year) : hy[hy.length - 1] || null, sk = y ? y.skills : {}, last = d.feedback[0];
  const strong = Object.keys(sk).filter(k => sk[k] >= 75), weak = Object.keys(sk).filter(k => sk[k] < 60);
  box.innerHTML = `<div class="ch"><h3>📘 ${esc(sn(d.subject))} – ${t('academic_history')}</h3><div class="chips"><select id="fs" style="width:auto">${(L.subjects || []).filter(s => ROWS.dash.subjects.some(x => x.id == s.id)).map(s => `<option value="${s.id}" ${s.id == sid ? 'selected' : ''}>${esc(sn(s))}</option>`).join('')}</select><select id="fy" style="width:auto">${hy.map(h => `<option value="${esc(h.annee)}" ${y && h.annee === y.annee ? 'selected' : ''}>${h.niveau ? PRE[h.cycle] + h.niveau + ' · ' : ''}${esc(h.annee)}</option>`).join('')}</select></div></div>
  <div class="dn">${ring(y ? y.avg : null, y && y.avg >= 85 ? t('excellent') : '')}<div style="flex:1;min-width:200px">${skillBars(sk)}</div></div><h3 class="sp">${t('progress_evolution')}</h3>${hy.length ? lineChart(hy.map(h => h.niveau ? PRE[h.cycle] + h.niveau : h.annee), [{ data: hy.map(h => h.avg), color: '#8B1A2F' }]) : ''}
  <div class="grid2" style="margin-top:10px"><div><b>💪 ${t('strengths')}</b>${tags(strong)}<br><b>⚠️ ${t('difficulties')}</b>${tags(weak, 'bad')}</div><div><b>👩‍🏫 ${t('teachers_comment')}</b>${last ? `<blockquote>“${esc(last.text)}”<small>${esc(last.teacher)}</small></blockquote>` : `<p class="muted">${t('no_data')}</p>`}</div></div><a href="#/subjects/${sid}">${t('view_details')} →</a>`;
  $('#fs', box).onchange = e => featured(el, e.target.value); $('#fy', box).onchange = e => featured(el, sid, e.target.value); counters(box);
}

async function profileV(el) {
  const d = await api('profile'), p = d.profile; el.innerHTML = `<div class="ph"><h2>${t('n_profile')}</h2></div>
  <div class="grid2"><div class="card"><div class="who" style="display:flex;gap:16px;align-items:center;margin-bottom:14px"><span class="avp">${d.avatar ? `<img src="../uploads/avatars/${esc(d.avatar)}" alt="">` : esc((p.prenom || '?')[0])}</span><div><h3 style="margin:0">${esc(p.prenom + ' ' + p.nom)}</h3><span class="lvl-chip">${esc(tr(p.cycle))} ${p.niveau}</span></div></div>
  <dl class="kv"><dt>${t('full_name')}</dt><dd>${esc(p.prenom + ' ' + p.nom)}</dd><dt>${t('birth_date')}</dt><dd>${fmt(p.date_naissance)}</dd><dt>${t('school')}</dt><dd>${esc(p.ecole || '—')}</dd><dt>${t('wilaya')}</dt><dd>${esc(p.wilaya || '—')}</dd><dt>${t('current_grade')}</dt><dd>${esc(tr(p.cycle))} ${p.niveau} (${lvl(p)})</dd><dt>${t('class')}</dt><dd>${esc(p.classe || '—')}</dd><dt>${t('year')}</dt><dd>${esc(p.annee_scolaire || '—')}</dd><dt>${t('student_id')}</dt><dd>${esc(p.code_lumetra)}</dd><dt>${t('email')}</dt><dd>${esc(d.email)}</dd></dl><a class="btn ghost" href="#/settings" style="margin-top:12px">📷 ${t('change_picture')}</a></div>
  <div class="card"><h3>🗺️ ${t('previous_path')}</h3><p class="muted">${t('path_note')}</p><ol class="tl">${d.path.map(h => `<li><b>${esc(h.annee_scolaire)}</b> — ${esc(h.ecole)} <span class="muted">(${esc(h.wilaya || '')})</span> · ${esc(tr(h.cycle))} ${h.niveau} ${badge(h.statut === 'en_cours' ? 'current' : 'done')}</li>`).join('')}</ol></div></div>`;
}

async function journeyV(el) {
  const d = await api('journey'); el.innerHTML = `<div class="ph"><h2>${t('n_journey')}</h2></div><div class="card"><div class="jr">${d.cycles.map((c, i) => { const st = c.years.some(y => y.status === 'current') ? 'current' : c.years.some(y => y.status === 'done') ? 'done' : 'locked'; return `${i ? '<span class="ar">➜</span>' : ''}<div class="st ${st}" data-cy="${c.cycle}"><div class="ci">${{ primaire: '📖', moyen: '🎓', secondaire: '🏫' }[c.cycle]}</div><b>${t(c.cycle)}</b><small>${PRE[c.cycle]}1 – ${PRE[c.cycle]}${CYN[c.cycle]}</small></div>`; }).join('')}</div></div><div id="yrs"></div>`;
  const show = c => { const cy = d.cycles.find(x => x.cycle === c); $('#yrs', el).innerHTML = `<div class="card"><h3>${t(c)}</h3><div class="yrs">${cy.years.map(y => `<div class="yr ${y.status}" ${y.status !== 'locked' ? `data-href="#/journey/${c}/${y.niveau}"` : ''}><b>${PRE[c]}${y.niveau}</b><small>${y.annee ? esc(y.annee) : t('locked')}</small>${y.avg != null ? `<small style="font-weight:700">${y.avg}%</small>` : ''}</div>`).join('')}</div></div>`; };
  el.onclick = e => { const s = e.target.closest('[data-cy]'); if (s) show(s.dataset.cy); }; const cur = d.cycles.find(c => c.years.some(y => y.status === 'current')); show(cur ? cur.cycle : 'primaire');
}
async function journeyYear(el, id, extra) {
  const d = await api('journey', { q: { cycle: id, niveau: extra } }), y = d.year;
  el.innerHTML = `<div class="ph"><h2><a href="#/journey" class="back">‹</a> ${t(id)} ${PRE[id]}${extra} · ${esc(y.annee_scolaire)}</h2><div class="pa">${ring(d.avg, t('average'))}</div></div><p class="muted">${esc(y.ecole)}</p>
  <div class="cards">${d.subjects.map(s => `<div class="sc" data-href="#/subjects/${s.id}"><div class="top2"><span style="font-size:30px">${EMO[s.code] || '📘'}</span><div><b>${esc(sn(s))}</b><small style="color:${sc(s.avg)};font-weight:700">${s.avg}%</small></div></div>${skillBars(s.skills)}</div>`).join('') || `<p class="muted">${t('no_data')}</p>`}</div>
  <div class="card"><h3>${t('teacher_feedback')}</h3>${d.comments.map(c => `<blockquote>“${esc(c.text)}”<small>${esc(c.teacher)} · ${fmt(c.dt)} · ${esc(tr(c.skill))}</small></blockquote>`).join('') || `<p class="muted">${t('no_data')}</p>`}</div>`; counters(el);
}

async function subjectsV(el) {
  const l = await api('subjects'); el.innerHTML = `<div class="ph"><h2>${t('n_subjects')}</h2></div><div class="subj">${l.map(s => `<div class="sj" data-href="#/subjects/${s.id}"><div class="em">${EMO[s.code] || '📘'}</div>${esc(sn(s))}<b>${s.avg}%</b><button class="btn sm">${t('view_details')} →</button></div>`).join('') || `<p class="muted">${t('no_data')}</p>`}</div>`;
}
let STAB = 'hist', RYEAR = '';
async function subjectDetail(el, id) {
  const d = await api('subjects', { q: { id } }), s = d.subject, hy = d.history, ys = hy.map(h => h.annee);
  const tabs = [['hist', 'academic_history'], ['res', 'detailed_results'], ['skills', 'skills_analysis'], ['sw', 'strengths_weaknesses'], ['fb', 'teacher_feedback']];
  el.innerHTML = `<div class="ph"><h2><a href="#/subjects" class="back">‹</a> ${EMO[s.code] || ''} ${esc(sn(s))}</h2></div><div class="tabs2">${tabs.map(([k, l]) => `<button class="${STAB === k ? 'on' : ''}" data-tab="${k}">${t(l)}</button>`).join('')}</div><div id="tb"></div>`;
  const draw = () => {
    const b = $('#tb', el), skAll = [...new Set(hy.flatMap(h => Object.keys(h.skills)))];
    if (STAB === 'hist') b.innerHTML = `<div class="card"><h3>${t('progress_evolution')}</h3>${hy.length ? lineChart(hy.map(h => (h.niveau ? PRE[h.cycle] + h.niveau + ' ' : '') + h.annee), [{ data: hy.map(h => h.avg), color: '#8B1A2F' }]) : `<p class="muted">${t('no_data')}</p>`}</div>
      <div class="card"><h3>${t('skills_by_year')}</h3><div class="tw"><table class="hm"><thead><tr><th></th>${hy.map(h => `<th>${h.niveau ? PRE[h.cycle] + h.niveau : ''}<br>${esc(h.annee)}</th>`).join('')}</tr></thead><tbody>${skAll.map(k => `<tr><td class="nm2">${esc(tr(k))}</td>${hy.map(h => `<td style="background:${heat(h.skills[k])}">${h.skills[k] ?? '—'}</td>`).join('')}</tr>`).join('')}<tr><td class="nm2"><b>${t('average')}</b></td>${hy.map(h => `<td style="background:${heat(h.avg)}"><b>${h.avg}</b></td>`).join('')}</tr></tbody></table></div></div>`;
    if (STAB === 'res') b.innerHTML = `<div class="card"><div class="ch"><h3>${t('detailed_results')}</h3><select id="ry" style="width:auto"><option value="">${t('year')}: ${t('all')}</option>${ys.map(y => `<option ${y === RYEAR ? 'selected' : ''}>${esc(y)}</option>`).join('')}</select></div>${table([{ h: 'date', f: r => fmt(r.dt) }, { h: 'skill', f: r => esc(tr(r.skill)) }, { h: 'score', f: r => `<b style="color:${sc(+r.note)}">${r.note}</b>` }, { h: 'teacher', f: r => esc(r.teacher) }, { h: 'comment', f: r => esc(r.comment || '') }], d.results.filter(r => !RYEAR || r.annee === RYEAR))}<p class="muted">🔒 ${t('read_only')}</p></div>`;
    if (STAB === 'skills') b.innerHTML = `<div class="card"><h3>${t('skills_analysis')} · ${esc(d.year)}</h3>${table([{ h: 'skill', f: k => `<b>${esc(tr(k))}</b>` }, { h: 'start', f: k => d.skills[k].start == null ? '—' : d.skills[k].start + '%' }, { h: 'current', f: k => `<b style="color:${sc(d.skills[k].current)}">${d.skills[k].current}%</b>` }, { h: 'change', f: k => trend(d.skills[k].delta) }, { h: 'prev_year', f: k => d.skills[k].prev == null ? '—' : d.skills[k].prev + '%' }], Object.keys(d.skills))}</div>
      <div class="card"><h3>📖 ${t('lessons_level')}</h3>${d.lessons.map(x => `<div class="li" style="display:block"><span class="tp ${x.type}">${esc(tr(x.type))}</span> <b>${esc(x.titre)}</b>${x.fichier ? ` <a href="../uploads/${esc(x.fichier)}" target="_blank" rel="noopener">📎 ${esc(x.fichier_nom || '')}</a>` : ''}${x.objectifs ? `<small>${esc(x.objectifs)}</small>` : ''}</div>`).join('') || `<p class="muted">${t('no_data')}</p>`}</div>`;
    if (STAB === 'sw') b.innerHTML = `<div class="grid2"><div class="card"><h3>💪 ${t('strengths')}</h3>${tags(d.strong)}<h3 class="sp">📈 ${t('improving')}</h3>${tags(d.improving)}</div><div class="card"><h3>⚠️ ${t('difficulties')}</h3>${tags(d.weak, 'bad')}<p class="muted" style="margin-top:12px">${t('ai_disclaimer')}</p></div></div>`;
    if (STAB === 'fb') b.innerHTML = `<div class="card"><h3>${t('teacher_feedback')}</h3>${d.feedback.map(f => `<blockquote>“${esc(f.text)}”<small>${esc(f.teacher)} · ${fmt(f.dt)}${f.skill ? ' · ' + esc(tr(f.skill)) : ''}</small></blockquote>`).join('') || `<p class="muted">${t('no_data')}</p>`}</div>`;
    const ry = $('#ry', el); if (ry) ry.onchange = e => { RYEAR = e.target.value; draw(); };
  };
  el.onclick = e => { const c = e.target.closest('[data-tab]'); if (c) { STAB = c.dataset.tab; $$('.tabs2 button', el).forEach(x => x.classList.toggle('on', x === c)); draw(); } }; draw();
}

let EXT = 'all';
async function exercisesV(el) {
  const l = await api('exercises'), f = { all: () => true, pending: x => x.statut === 'assigne', done: x => x.statut !== 'assigne', recommended: x => x.recommended == 1, remedial: x => x.remedial == 1, quiz: x => ['mcq', 'tf'].includes(x.type) };
  el.innerHTML = `<div class="ph"><h2>${t('n_exercises')}</h2></div><div class="tabs">${Object.keys(f).map(k => `<button class="chip ${EXT === k ? 'on' : ''}" data-ef="${k}">${t('ef_' + k)}</button>`).join('')}</div>
  <div class="cards">${l.filter(f[EXT]).map(x => `<div class="sc" data-href="#/exercises/${x.id}"><div class="ch"><b>${esc(x.titre)}</b>${badge(x.statut === 'assigne' ? 'pending' : x.statut)}</div><div><span class="tp ${x.type}">${esc(t('xt_' + x.type))}</span> <span class="tag">${esc(tr(x.competence))}</span> ${x.remedial == 1 ? `<span class="tag bad">🤖 ${t('remedial')}</span>` : ''}${x.recommended == 1 ? `<span class="tag">⭐ ${t('recommended')}</span>` : ''}</div><small>${esc(sn(subj(x.sid)))} · ${x.cycle ? PRE[x.cycle] + x.niveau : ''} · ${t('difficulty')}: ${t('df_' + x.difficulte)}</small><div class="ft"><small>${t('deadline')}: ${fmt(x.date_limite)}</small>${x.note != null ? `<b style="color:${sc(+x.note)}">${x.note}%</b>` : `<button class="btn sm">${x.statut === 'assigne' ? t('start') : t('view')} →</button>`}</div></div>`).join('') || `<p class="muted">${t('no_data')}</p>`}</div>`;
  el.onclick = e => { const c = e.target.closest('[data-ef]'); if (c) { EXT = c.dataset.ef; exercisesV(el); } };
}
async function exerciseDo(el, id) {
  const d = await api('exercises', { q: { id } }), x = d.exercise, open = x.statut === 'assigne', t0 = Date.now(); let tm;
  const qh = (q, i) => { const ch = q.choix || []; let inp;
    if (!open) inp = `<p><b>${t('your_answer')}</b></p>`; else if (['mcq', 'tf'].includes(x.type)) inp = ch.map(c => `<label class="opt"><input type="radio" name="q${q.id}" value="${esc(c)}">${esc(c)}</label>`).join(''); else if (['writing', 'reading', 'listening'].includes(x.type)) inp = `<textarea name="q${q.id}" rows="4" placeholder="${esc(t('type_answer'))}"></textarea>`; else inp = `<input name="q${q.id}" placeholder="${esc(t('type_answer'))}">`;
    return `<div class="q ${q.ok === 1 ? 'ok' : q.ok === 0 ? 'no' : ''}"><b>${i + 1}. ${esc(q.enonce)}</b>${inp}${q.ok != null ? `<p>${q.ok ? '✅ ' + t('correct') : '❌ ' + t('incorrect') + (q.reponse ? ' — ' + t('correct_answer') + ': <b>' + esc(q.reponse) + '</b>' : '')}</p>` : ''}</div>`; };
  el.innerHTML = `<div class="ph"><h2><a href="#/exercises" class="back">‹</a> ${esc(x.titre)}</h2>${open ? `<span class="timer" id="tm">00:00</span>` : badge(x.statut === 'assigne' ? 'pending' : x.statut)}</div>
  <div class="card"><span class="tp ${x.type}">${esc(t('xt_' + x.type))}</span> <span class="tag">${esc(tr(x.competence))}</span> ${x.remedial == 1 ? `<span class="tag bad">🤖 ${t('remedial')}</span>` : ''}<p>${esc(x.consignes || '')}</p><small>${t('deadline')}: ${fmt(x.date_limite)} · ${t('difficulty')}: ${t('df_' + x.difficulte)}</small>${x.remedial == 1 ? `<p class="muted">${t('ai_disclaimer')}</p>` : ''}</div>
  ${!open && x.note != null ? `<div class="card" style="text-align:center">${ring(x.note, t('your_score'))}${x.feedback ? `<p class="muted">${esc(x.feedback)}</p>` : ''}</div>` : ''}${!open && x.statut === 'rendu' ? `<div class="notice">⏳ ${t('waiting_teacher')}</div>` : ''}
  <form id="xf">${d.questions.map(qh).join('')}${open ? `<button class="btn">${t('submit_answers')}</button>` : ''}</form>`; counters(el);
  if (open) { tm = setInterval(() => { const s = Math.floor((Date.now() - t0) / 1000); const n = $('#tm'); if (!n) return clearInterval(tm); n.textContent = String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); }, 1000);
    $('#xf', el).onsubmit = async e => { e.preventDefault(); if (!confirm(t('confirm_submit'))) return; const fd = new FormData(e.target), answers = {}; d.questions.forEach(q => answers[q.id] = fd.get('q' + q.id) || '');
      try { const r = await send('exercises', 'POST', { answers, temps: Math.floor((Date.now() - t0) / 1000) }, { id, a: 'submit' }); clearInterval(tm); toast(r.status === 'corrige' ? fill(t('your_score_is'), { n: r.note }) : t('submitted_ok')); exerciseDo(el, id); } catch (x) { } }; }
}

let PSEL = null;
async function progressV(el) {
  const q = PSEL || {}, d = await api('progress', { q }); PSEL = { subjects: d.selected.join(','), y1: d.y1, y2: d.y2 }; const ys = d.years.map(y => y.annee), COL = ['#8B1A2F', '#4F7CC4'];
  el.innerHTML = `<div class="ph"><h2>${t('n_progress')}</h2></div>
  <div class="card"><h3>${t('overall_evolution')}</h3>${d.years.length ? lineChart(d.years.map(y => (y.niveau ? PRE[y.cycle] + y.niveau + ' ' : '') + y.annee), [{ data: d.years.map(y => y.avg), color: '#8B1A2F' }]) : `<p class="muted">${t('no_data')}</p>`}</div>
  <div class="card"><div class="ch"><h3>${t('subject_evolution')} <small>(${t('pick_two')})</small></h3></div><div class="cm" id="ss">${(L.subjects || []).filter(s => d.years.some(y => y.subjects[s.id] != null)).map(s => `<label><input type="checkbox" value="${s.id}" ${d.selected.includes(s.id) ? 'checked' : ''}>${EMO[s.code] || ''} ${esc(sn(s))}</label>`).join('')}</div>
  ${d.months.length ? lineChart(d.months, d.series.map((s, i) => ({ data: s.data, color: COL[i % 2] }))) : ''}<div class="lg">${d.series.map((s, i) => `<span><i style="background:${COL[i % 2]}"></i>${esc(sn(subj(s.sid)))}</span>`).join('')}</div></div>
  <div class="card"><div class="ch"><h3>${t('compare_years')}</h3><div class="chips"><select id="y1" style="width:auto">${ys.map(y => `<option ${y === d.y1 ? 'selected' : ''}>${esc(y)}</option>`).join('')}</select><span>vs</span><select id="y2" style="width:auto">${ys.map(y => `<option ${y === d.y2 ? 'selected' : ''}>${esc(y)}</option>`).join('')}</select></div></div>
  ${table([{ h: 'skill', f: r => `<b>${esc(tr(r.skill))}</b>` }, { h: 'a', f: r => r.a == null ? '—' : r.a + '%' }, { h: 'b', f: r => r.b == null ? '—' : r.b + '%' }, { h: 'change', f: r => trend(r.delta) }], d.compare)}</div>
  <div class="grid2"><div class="card"><h3>📈 ${t('improved_skills')}</h3>${tags(d.improved)}</div><div class="card"><h3>🎯 ${t('skills_to_work')}</h3>${tags(d.to_work, 'bad')}<p class="muted" style="margin-top:10px">${t('ai_disclaimer')}</p></div></div>`;
  const re = () => { const sel = $$('#ss input:checked', el).map(i => i.value).slice(-2); PSEL = { subjects: sel.join(','), y1: $('#y1', el).value, y2: $('#y2', el).value }; progressV(el); };
  $('#ss', el).onchange = re; $('#y1', el).onchange = re; $('#y2', el).onchange = re;
}

let PFF = { type: '', subject: '', annee: '' };
async function portfolioV(el) {
  const [l, dash] = await Promise.all([api('portfolio', { q: PFF }), api('dashboard')]), have = new Set(dash.badges.map(b => b.code)), TY = ['project', 'research', 'writing', 'certificate', 'achievement', 'skill']; ROWS.pf = Object.fromEntries(l.map(x => [x.id, x]));
  el.innerHTML = `<div class="ph"><h2>${t('n_portfolio')}</h2><button class="btn" data-act="pf-add">＋ ${t('add_work')}</button></div>
  <div class="card"><h3>🏅 ${t('achievements')} (${have.size}/${Object.keys(BDG).length})</h3><div class="bdg">${Object.keys(BDG).map(c => `<div class="${have.has(c) ? 'on' : ''}"><div class="b">${have.has(c) ? BDG[c] : '🔒'}</div><small style="font-weight:600;color:inherit">${t('bd_' + c)}</small></div>`).join('')}</div></div>
  <div class="card"><div class="filters"><select data-f="type"><option value="">${t('type')}: ${t('all')}</option>${TY.map(x => `<option value="${x}" ${PFF.type === x ? 'selected' : ''}>${t('pt_' + x)}</option>`).join('')}</select><select data-f="subject"><option value="">${t('subject')}: ${t('all')}</option>${(L.subjects || []).map(s => `<option value="${s.id}" ${PFF.subject == s.id ? 'selected' : ''}>${esc(sn(s))}</option>`).join('')}</select><input data-f="annee" placeholder="${esc(t('year'))} 2026/2027" value="${esc(PFF.annee)}"></div>
  <div class="cards">${l.map(x => `<div class="pf"><div class="ph2">${{ project: '🧪', research: '🔎', writing: '✍️', certificate: '📜', achievement: '🏆', skill: '🛠️' }[x.type]}</div><div class="bd2"><h4>${esc(x.titre)}</h4><div><span class="tag">${t('pt_' + x.type)}</span> <span class="muted">${esc(x.annee_scolaire || '')}</span></div><small>${esc(x.description || '')}</small>${x.fichier ? `<a href="../uploads/portfolio/${esc(x.fichier)}" target="_blank" rel="noopener">📎 ${esc(x.fichier_nom || '')}</a>` : ''}<div class="ra" style="margin-top:auto"><button class="mini" data-act="pf-edit" data-id="${x.id}">✎</button><button class="mini" data-act="pf-del" data-id="${x.id}">🗑</button></div></div></div>`).join('') || `<p class="muted">${t('no_data')}</p>`}</div></div>`;
  $$('[data-f]', el).forEach(i => i.onchange = () => { PFF[i.dataset.f] = i.value; portfolioV(el); });
}
function pfForm(x = {}) {
  const TY = ['project', 'research', 'writing', 'certificate', 'achievement', 'skill'], v = { type: 'project', annee_scolaire: L.current_year, ...x };
  const m = modal(t(x.id ? 'edit' : 'add_work'), `<form class="fg"><label class="full"><span>${t('title')} *</span><input name="titre" required value="${esc(v.titre || '')}"></label><label><span>${t('type')}</span><select name="type">${TY.map(k => `<option value="${k}" ${v.type === k ? 'selected' : ''}>${t('pt_' + k)}</option>`).join('')}</select></label>
  <label><span>${t('subject')}</span><select name="matiere_id"><option value="">—</option>${(L.subjects || []).map(s => `<option value="${s.id}" ${v.matiere_id == s.id ? 'selected' : ''}>${esc(sn(s))}</option>`).join('')}</select></label><label><span>${t('year')}</span><input name="annee_scolaire" value="${esc(v.annee_scolaire)}"></label><label><span>${t('file')}</span><input type="file" name="fichier"></label>
  <label class="full"><span>${t('description')}</span><textarea name="description" rows="3">${esc(v.description || '')}</textarea></label><div class="mf full"><button type="button" class="btn ghost" data-close>${t('cancel')}</button><button class="btn">${t('save')}</button></div></form>`);
  $('form', m).onsubmit = async e => { e.preventDefault(); try { await api('portfolio', { method: 'POST', q: x.id ? { id: x.id } : {}, form: new FormData(e.target) }); m.remove(); toast(t('saved')); route(); } catch (err) { } };
}

async function notificationsV(el) {
  const d = await api('notifications');
  const txt = i => i.kind === 'admin' ? i.b : fill(t('ns_' + i.kind), { b: i.kind === 'badge' ? t('bd_' + i.b) : i.b });
  el.innerHTML = `<div class="ph"><h2>${t('n_notifications')} ${d.unread ? `<span class="bd actif">${d.unread}</span>` : ''}</h2><button class="btn ghost" data-act="read-all">✔ ${t('mark_all_read')}</button></div><div class="card" style="padding:0">${d.items.map(i => `<div class="nt ${i.read ? '' : 'unread'}" data-key="${esc(i.key)}" data-link="${esc(i.link)}"><span class="dot"></span><div style="flex:1">${{ new_ex: '📝', ai: '🤖', result: '📊', feedback: '💬', reminder: '⏰', badge: '🏅', admin: '📢' }[i.kind]} ${esc(txt(i))}${i.msg ? `<small>${esc(i.msg)}</small>` : ''}<small>${fmtT(i.dt)}</small></div></div>`).join('') || `<p class="muted" style="padding:20px">${t('no_data')}</p>`}</div>`;
  el.onclick = async e => { const n = e.target.closest('.nt'); if (!n) return; await send('notifications', 'POST', { key: n.dataset.key }, { a: 'read' }); if (n.dataset.link) location.hash = n.dataset.link; else notificationsV(el); refreshBell(); };
}

async function settingsV(el) {
  const d = await api('settings'), pf = d.prefs, ck = (k, l) => `<label class="ck"><input type="checkbox" name="${k}" ${pf[k] == 1 ? 'checked' : ''}> ${t(l)}</label>`;
  el.innerHTML = `<div class="ph"><h2>${t('n_settings')}</h2></div><div class="grid2"><div class="card"><h3>👤 ${t('account')}</h3><div style="display:flex;gap:14px;align-items:center;margin-bottom:12px"><span class="avp">${d.user.avatar ? `<img src="../uploads/avatars/${esc(d.user.avatar)}" alt="">` : esc(d.user.nom[0])}</span><div><b>${esc(d.user.nom)}</b><small>${esc(d.user.email)}</small></div></div>
    <form id="av"><label><span>${t('change_picture')} (png, jpg, webp · 2 MB)</span><input type="file" name="avatar" accept="image/*" required></label><button class="btn sm" style="margin-top:8px">📷 ${t('upload')}</button></form>
    <h3 class="sp">${t('language')}</h3><select id="lg2">${['en', 'fr', 'ar'].map(c => `<option value="${c}" ${LANG === c ? 'selected' : ''}>${{ en: 'English', fr: 'Français', ar: 'العربية' }[c]}</option>`).join('')}</select>
    <h3 class="sp">🔑 ${t('change_password')}</h3><button class="btn ghost" data-act="pwd">${t('change_password')}</button></div>
  <div class="card"><h3>🔔 ${t('notif_prefs')}</h3><form id="pf3">${ck('notif_exercices', 'pn_exercices')}${ck('notif_resultats', 'pn_resultats')}${ck('notif_feedback', 'pn_feedback')}${ck('notif_rappels', 'pn_rappels')}${ck('notif_badges', 'pn_badges')}
    <h3 class="sp">🔒 ${t('privacy')}</h3>${ck('portfolio_visible', 'pn_portfolio')}<p class="muted">${t('privacy_student')}</p><button class="btn sm">${t('save')}</button></form>
    <h3 class="sp">🗄️ ${t('manage_account')}</h3><a class="btn ghost" href="api.php?r=settings&a=export">⬇ ${t('download_data')}</a><p class="muted">${t('delete_note')}</p></div></div>`;
  $('#lg2', el).onchange = e => { setLang(e.target.value); shell(); route(); };
  $('#pf3', el).onsubmit = async e => { e.preventDefault(); const fd = new FormData(e.target), b = {}; ['notif_exercices', 'notif_resultats', 'notif_feedback', 'notif_rappels', 'notif_badges', 'portfolio_visible'].forEach(k => b[k] = fd.get(k) ? 1 : 0); await send('settings', 'PUT', b); toast(t('saved')); };
  $('#av', el).onsubmit = async e => { e.preventDefault(); try { const r = await api('settings', { method: 'POST', q: { a: 'avatar' }, form: new FormData(e.target) }); L.avatar = r.avatar; toast(t('saved')); shell(); route(); } catch (x) { } };
}
function pwdForm() {
  const m = modal(t('change_password'), `<form class="fg"><label class="full"><span>${t('current_password')}</span><input type="password" name="old" required></label><label class="full"><span>${t('new_password')}</span><input type="password" name="new" required></label><div class="mf full"><button type="button" class="btn ghost" data-close>${t('cancel')}</button><button class="btn">${t('save')}</button></div></form>`);
  $('form', m).onsubmit = async e => { e.preventDefault(); try { await send('settings', 'POST', Object.fromEntries(new FormData(e.target)), { a: 'password' }); m.remove(); toast(t('saved')); } catch (x) { } };
}

async function cardV(el) {
  const c = await api('card'); ROWS.card = c;
  el.innerHTML = `<div class="ph"><h2>${t('n_card')}</h2><div class="pa"><button class="btn" data-act="card-print">🖨 ${t('card_print')}</button><button class="btn ghost" data-act="card-regen">♻ ${t('card_regen')}</button></div></div><p class="notice">🔒 ${t('card_privacy')}</p><p class="muted">${t('card_help_student')} <a href="#/settings">📷 ${t('change_picture')}</a></p><div class="cardrow">${Card.front(c)}${Card.back(c)}</div>`;
}

// ---------- actions, coquille, routeur ----------
const ACT = {
  'card-print': () => Card.print([ROWS.card], true), 'card-regen': async () => { if (confirm(t('card_regen_confirm'))) { await send('card', 'POST', null, { a: 'regen' }); toast(t('saved')); route(); } },
  'pf-add': () => pfForm(), 'pf-edit': d => pfForm(ROWS.pf[d.id]), 'pf-del': async d => { if (confirm(t('confirm'))) { await send('portfolio', 'DELETE', null, { id: d.id }); toast(t('saved')); route(); } },
  'read-all': async () => { await send('notifications', 'POST', null, { a: 'readall' }); route(); refreshBell(); }, pwd: pwdForm, burger: () => document.body.classList.toggle('nav-open'), logout: () => { },
};
const NAV = [['dashboard', '🏠'], ['profile', '👤'], ['card', '🪪'], ['journey', '🗺️'], ['subjects', '📚'], ['exercises', '✏️'], ['progress', '📊'], ['portfolio', '🏆'], ['notifications', '🔔']];
function shell() {
  $('#app').innerHTML = `<div class="app"><aside class="side"><div class="brand">📖 <b>Lumetra</b></div><nav class="nav">${NAV.map(([k, i]) => `<a href="#/${k}" data-k="${k}"><span>${i}</span>${esc(t('n_' + k))}</a>`).join('')}</nav><nav class="nav" style="flex:0;border-top:1px solid rgba(255,255,255,.2);padding-top:8px"><a href="#/settings" data-k="settings"><span>⚙️</span>${t('n_settings')}</a><a data-act="logout" style="cursor:pointer"><span>⎋</span>${t('logout')}</a></nav></aside>
  <div class="col"><header class="top"><button class="burger" data-act="burger">☰</button><div class="search"><input id="gs" placeholder="${esc(t('search_s'))}" autocomplete="off"><div id="sr" class="dd"></div></div>
  <select id="lg">${['en', 'fr', 'ar'].map(c => `<option value="${c}" ${LANG === c ? 'selected' : ''}>${c.toUpperCase()}</option>`).join('')}</select><a class="icon" href="#/notifications">🔔<i id="bc" hidden></i></a><a href="#/profile">${avatarHtml()}</a></header><main id="main"></main></div></div>`;
  $('#lg').onchange = e => { setLang(e.target.value); shell(); route(); refreshBell(); };
  let tm; $('#gs').oninput = e => { clearTimeout(tm); tm = setTimeout(async () => { const q = e.target.value.trim(), box = $('#sr'); if (q.length < 2) { box.classList.remove('on'); return; } const r = await api('search', { q: { q } });
    const it = [...r.exercises.map(x => [`#/exercises/${x.id}`, '✏️ ' + x.titre, '']), ...r.lessons.map(x => [`#/subjects/${x.matiere_id}`, '📖 ' + x.titre, ''])]; box.innerHTML = it.length ? it.map(i => `<a href="${esc(i[0])}"><b>${esc(i[1])}</b></a>`).join('') : `<p class="muted">${t('no_data')}</p>`; box.classList.add('on'); }, 250); };
}
async function refreshBell() { try { const d = await api('notifications'), b = $('#bc'); if (b) { b.hidden = !d.unread; b.textContent = d.unread; } } catch (e) { } }
function route() {
  const [name, id, extra] = (location.hash.replace(/^#\/?/, '') || 'dashboard').split('/');
  const map = { dashboard, profile: profileV, journey: id ? journeyYear : journeyV, subjects: id ? subjectDetail : subjectsV, exercises: id ? exerciseDo : exercisesV, progress: progressV, portfolio: portfolioV, notifications: notificationsV, settings: settingsV, card: cardV };
  const k = map[name] ? name : 'dashboard'; $$('.nav a').forEach(a => a.classList.toggle('on', a.dataset.k === k)); document.body.classList.remove('nav-open');
  const box = document.createElement('div'); box.className = 'view'; $('#main').replaceChildren(box); box.innerHTML = `<p class="muted">${t('loading')}</p>`;
  Promise.resolve(map[k](box, id, extra)).catch(e => { box.innerHTML = `<p class="err">${esc(tr((e && e.error) || 'server'))}</p>`; console.error(e); });
}
document.addEventListener('click', async e => {
  const a = e.target.closest('[data-act]');
  if (a && ACT[a.dataset.act]) { if (a.dataset.act === 'logout') { await fetch('../auth.php?a=logout', { method: 'POST', headers: { 'X-CSRF': BOOT.csrf } }); location.href = '../login.php'; return; } ACT[a.dataset.act](a.dataset); return; }
  const r = e.target.closest('[data-href]'); if (r && !e.target.closest('button:not(.btn),a')) location.hash = r.dataset.href;
  if (!e.target.closest('.dwrap,.search')) $$('.dd.on').forEach(d => d.classList.remove('on'));
});
window.addEventListener('hashchange', route);
(async () => { await loadL(); shell(); route(); refreshBell(); })();
