<?php require 'inc.php'; if (me()) { header('Location: ' . (['enseignant' => 'teacher/index.php', 'eleve' => 'student/index.php'][me()['role']] ?? 'index.php')); exit; } ?>
<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Lumetra Admin</title><link rel="stylesheet" href="assets/app.css"></head>
<body class="login-page">
<div class="login-card">
  <div class="logo">🎓</div><h1>Lumetra</h1><p class="muted" data-i="login_sub"></p>
  <div class="chips center" id="langs"></div>
  <form id="f">
    <label><span data-i="email"></span><input type="email" name="email" required autocomplete="username"></label>
    <label><span data-i="password"></span><input type="password" name="password" required autocomplete="current-password"></label>
    <div id="err" class="err"></div>
    <button class="btn wide" data-i="sign_in"></button>
  </form>
  <p class="muted"><span data-i="no_account"></span> <a href="register.php" data-i="student_signup"></a></p>
</div>
<script src="assets/i18n.js"></script>
<script>
function draw(){ applyI18n(); document.getElementById('langs').innerHTML = ['en','fr','ar'].map(c=>`<button type="button" class="chip ${LANG===c?'on':''}" data-l="${c}">${{en:'English',fr:'Français',ar:'العربية'}[c]}</button>`).join(''); }
document.getElementById('langs').onclick = e => { const c = e.target.dataset.l; if (c) { setLang(c); draw(); } };
document.getElementById('f').onsubmit = async e => {
  e.preventDefault(); const err = document.getElementById('err'); err.textContent = '';
  const r = await fetch('auth.php?a=login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.fromEntries(new FormData(e.target))) });
  const d = await r.json().catch(() => ({ error: 'server' }));
  if (r.ok) { const nx = new URLSearchParams(location.search).get('next'); location.href = nx && /^scan\.php\?t=[a-f0-9]{24}$/.test(nx) ? nx : ({ enseignant: 'teacher/index.php', eleve: 'student/index.php' }[d.role] || 'index.php'); } else err.textContent = t(d.error || 'server');
};
draw();
</script></body></html>
