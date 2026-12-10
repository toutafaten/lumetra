<?php require 'inc.php'; if (me()) { header('Location: index.php'); exit; } ?>
<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Lumetra – Student sign-up</title><link rel="stylesheet" href="assets/app.css"></head>
<body class="login-page">
<div class="login-card">
  <div class="logo">🎓</div><h1>Lumetra</h1><p class="muted" data-i="register_title"></p>
  <div class="chips center" id="langs"></div>
  <form id="f">
    <label><span data-i="full_name"></span><input name="nom" required></label>
    <label><span data-i="email"></span><input type="email" name="email" required autocomplete="username"></label>
    <label><span data-i="student_code"></span><input name="code" required placeholder="LUM-00001"></label>
    <label><span data-i="birth_date"></span><input type="date" name="date_naissance" required></label>
    <label><span data-i="password"></span><input type="password" name="password" required autocomplete="new-password"></label>
    <label><span data-i="confirm_pwd"></span><input type="password" name="confirm" required autocomplete="new-password"></label>
    <div id="err" class="err"></div>
    <button class="btn wide" data-i="create_account"></button>
  </form>
  <p class="muted"><span data-i="have_account"></span> <a href="login.php" data-i="sign_in"></a></p>
</div>
<script src="assets/i18n.js"></script>
<script>
function draw(){ applyI18n(); document.getElementById('langs').innerHTML = ['en','fr','ar'].map(c=>`<button type="button" class="chip ${LANG===c?'on':''}" data-l="${c}">${{en:'English',fr:'Français',ar:'العربية'}[c]}</button>`).join(''); }
document.getElementById('langs').onclick = e => { const c = e.target.dataset.l; if (c) { setLang(c); draw(); } };
document.getElementById('f').onsubmit = async e => {
  e.preventDefault(); const err = document.getElementById('err'), d = Object.fromEntries(new FormData(e.target)); err.style.color = '';
  if (d.password !== d.confirm) { err.textContent = t('pwd_mismatch'); return; } delete d.confirm;
  const r = await fetch('auth.php?a=register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) });
  const j = await r.json().catch(() => ({ error: 'server' }));
  if (r.ok) { err.style.color = '#2E9B54'; err.textContent = t('registered_student'); setTimeout(() => location.href = 'login.php', 1500); } else err.textContent = t(j.error || 'server');
};
draw();
</script></body></html>
