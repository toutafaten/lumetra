<?php require 'inc.php'; if (!me()) { header('Location: login.php'); exit; }
if (me()['role'] !== 'super_admin' && me()['role'] !== 'admin') { header('Location: ' . (me()['role'] === 'eleve' ? 'student/index.php' : 'teacher/index.php')); exit; }
$boot = json_encode(['user' => me(), 'csrf' => $_SESSION['csrf']], JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE); ?>
<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Lumetra Admin</title><link rel="stylesheet" href="assets/app.css"><link rel="stylesheet" href="assets/card.css"></head>
<body><div id="app"></div>
<script>window.BOOT = <?= $boot ?>;</script>
<script src="assets/i18n.js"></script><script src="assets/i18n_card.js"></script><script src="assets/qr.js"></script><script src="assets/card.js"></script><script src="assets/app.js"></script></body></html>
