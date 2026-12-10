/* Carte d'étudiant numérique : rendu (recto/verso), QR code, impression PDF, page de gestion. Dépend de QR (qr.js) et t() (i18n). */
const Card = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fill = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k] ?? '');
  const WEB = (() => { const m = location.pathname.match(/^(.*\/web\/)/); return location.origin + (m ? m[1] : location.pathname.replace(/[^/]*$/, '')); })();
  const url = tok => WEB + 'scan.php?t=' + tok;
  const code = c => c.cycle ? ({ primaire: 'P', moyen: 'M', secondaire: 'S' }[c.cycle] + c.niveau) : '';
  const level = c => c.cycle ? fill(t('card_lvl'), { y: t('yr_' + c.niveau), c: t('cy_' + c.cycle), l: code(c) }) : '—';
  const memo = new Map(), qr = tok => { if (!memo.has(tok)) memo.set(tok, QR.svg(url(tok))); return memo.get(tok); };
  const flag = '<svg viewBox="0 0 30 20"><rect width="15" height="20" fill="#0a7a3a"/><rect x="15" width="15" height="20" fill="#fff"/><path d="M17.4 5.5A5 5 0 1 0 17.4 14.5A4 4 0 1 1 17.4 5.5Z" fill="#d21034"/><text x="17.3" y="11.6" font-size="4.2" fill="#d21034">★</text></svg>';
  const sil = '<svg viewBox="0 0 60 80"><circle cx="30" cy="28" r="14" fill="#C95A72"/><path d="M6 80c2-22 16-30 24-30s22 8 24 30z" fill="#C95A72"/></svg>';
  const photo = c => c.photo ? `<img src="${WEB}uploads/avatars/${esc(c.photo)}" alt="">` : sil;
  const front = c => `<div class="lc front"><div class="lc-top"><div class="lc-logo"><span>🎓</span><div><b>Lumetra</b><small>${esc(t('card_motto'))}</small></div></div><div class="lc-title"><b>${esc(t('card_title'))}</b><i>${esc(t('card_sub'))}</i></div><div class="lc-flag">${flag}<span>${esc(t('card_edu'))}</span></div></div>
    <div class="lc-body"><div class="lc-photo">${photo(c)}</div><dl><dt>${esc(t('card_name'))}</dt><dd>${esc(c.prenom + ' ' + c.nom)}</dd><dt>${esc(t('card_level'))}</dt><dd>${esc(level(c))}</dd><dt>${esc(t('card_school'))}</dt><dd>${esc(c.ecole || '—')}</dd><dt>${esc(t('card_class'))}</dt><dd>${esc(c.classe || '—')}</dd><dt>${esc(t('card_id'))}</dt><dd>${esc(c.code_lumetra)}</dd></dl><div class="lc-qr">${qr(c.token)}<span>${esc(t('card_scan'))}</span></div></div>
    <div class="lc-foot"><i>“${esc(t('card_quote'))}”</i><div class="lc-ic"><span>📖<small>${esc(t('card_track'))}</small></span><span>📈<small>${esc(t('card_monitor'))}</small></span><span>🏆<small>${esc(t('card_celebrate'))}</small></span></div></div></div>`;
  const back = c => `<div class="lc back"><div class="lc-top"><div class="lc-logo"><span>🎓</span><div><b>Lumetra</b><small>${esc(t('card_motto'))}</small></div></div></div><div class="lc-bk"><p>“${esc(t('card_back_quote'))}”</p><div class="c3"><span>📖 ${esc(t('card_b1'))}</span><span>👥 ${esc(t('card_b2'))}</span><span>⭐ ${esc(t('card_b3'))}</span></div><small>${esc(t('card_back_note'))}</small><small>${esc(c.ecole || '')}</small></div></div>`;
  function print(list, withBack = true) {
    let box = document.getElementById('cardprint'); if (!box) { box = document.createElement('div'); box.id = 'cardprint'; document.body.appendChild(box); }
    box.innerHTML = list.map(c => `<div class="row">${front(c)}${withBack ? back(c) : ''}</div>`).join(''); document.body.classList.add('pc');
    const done = () => { document.body.classList.remove('pc'); box.innerHTML = ''; window.removeEventListener('afterprint', done); }; window.addEventListener('afterprint', done); setTimeout(() => window.print(), 80);
  }
  /** Page de cartes (aperçu + impression). o : { title, back, onRegen(id), onPhoto(id,file), reload() } */
  function page(el, list, o) {
    let withBack = true;
    const draw = () => {
      el.innerHTML = `<div class="ph"><h2>${o.back ? `<a href="${o.back}" class="back">‹</a> ` : ''}${esc(o.title)} <small style="display:inline">(${list.length})</small></h2><div class="pa"><label class="ck"><input type="checkbox" id="cb" ${withBack ? 'checked' : ''} style="width:auto"> ${esc(t('card_with_back'))}</label><button class="btn" id="cp">🖨 ${esc(t('card_print'))}</button></div></div><p class="notice">🔒 ${esc(t('card_privacy'))}</p>
      ${list.map(c => `<div class="card cwrap"><div class="ch"><h3>${esc(c.prenom + ' ' + c.nom)} <small style="display:inline">${esc(c.code_lumetra)}</small></h3><div class="pa">${o.onPhoto ? `<label class="btn ghost sm" style="cursor:pointer">📷 ${esc(t('card_photo'))}<input type="file" accept="image/*" hidden data-photo="${c.id}"></label>` : ''}${o.onRegen ? `<button class="btn ghost sm" data-regen="${c.id}">♻ ${esc(t('card_regen'))}</button>` : ''}<button class="btn ghost sm" data-one="${c.id}">🖨</button></div></div><div class="cardrow">${front(c)}${withBack ? back(c) : ''}</div></div>`).join('') || `<p class="muted">${esc(t('no_data'))}</p>`}`;
    };
    draw();
    el.onclick = async e => {
      if (e.target.closest('#cp')) return print(list, withBack);
      const one = e.target.closest('[data-one]'); if (one) return print(list.filter(c => c.id == one.dataset.one), withBack);
      const rg = e.target.closest('[data-regen]'); if (rg && confirm(t('card_regen_confirm'))) { await o.onRegen(+rg.dataset.regen); o.reload(); }
    };
    el.onchange = async e => {
      if (e.target.id === 'cb') { withBack = e.target.checked; draw(); return; }
      const f = e.target.closest('[data-photo]'); if (f && f.files[0]) { try { await o.onPhoto(+f.dataset.photo, f.files[0]); o.reload(); } catch (x) { } }
    };
  }
  return { front, back, print, page, url };
})();
