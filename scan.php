<?php
// Résolution d'un QR code de carte d'étudiant (ouvert par l'appareil photo d'un téléphone ou par le scanner Lumetra).
// Le QR ne contient qu'un jeton : l'accès dépend du compte connecté (enseignant = ses classes, admin = son école, élève = lui-même).
require 'inc.php';
$t = $_GET['t'] ?? '';
function deny() {
  http_response_code(403); ?><!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Lumetra</title>
  <body style="font-family:Segoe UI,Arial;display:grid;place-items:center;min-height:100vh;background:#FBE9EC;margin:0">
  <div style="background:#fff;border-radius:20px;padding:30px;max-width:420px;text-align:center;box-shadow:0 4px 14px rgba(139,26,47,.12)">
  <div style="font-size:42px">🔒</div><h2 style="color:#8B1A2F">Access denied · Accès refusé · الوصول مرفوض</h2>
  <p style="color:#7a6a6e">You are not allowed to view this student. · Vous n'avez pas accès à cet élève. · لا يحق لك الاطلاع على هذا التلميذ.</p>
  <a href="login.php" style="color:#8B1A2F;font-weight:600">Lumetra</a></div></body><?php exit;
}
if (!preg_match('/^[a-f0-9]{24}$/', $t)) deny();
if (!me()) { header('Location: login.php?next=' . urlencode('scan.php?t=' . $t)); exit; }
$u = me(); $uid = (int)$u['id'];
if ((int)q($pdo, "SELECT COUNT(*) FROM audit_log WHERE utilisateur_id=? AND action='qr_scan_refuse' AND cree_le > DATE_SUB(NOW(), INTERVAL 10 MINUTE)", [$uid])->fetchColumn() >= 15) deny();
$eid = (int)q($pdo, 'SELECT id FROM eleves WHERE qr_token=?', [$t])->fetchColumn(); $to = '';
if ($eid) {
  $cur = q($pdo, 'SELECT i.etablissement_id,i.classe_id FROM inscriptions i WHERE i.eleve_id=? ORDER BY i.id DESC LIMIT 1', [$eid])->fetch();
  switch ($u['role']) {
    case 'super_admin': $to = "index.php#/students/$eid"; break;
    case 'admin': if ($cur && (int)$cur['etablissement_id'] === (int)$u['etablissement_id']) $to = "index.php#/students/$eid"; break;
    case 'enseignant': if ($cur && $cur['classe_id'] && q($pdo, 'SELECT 1 FROM classes WHERE id=? AND enseignant_id=?', [$cur['classe_id'], $uid])->fetch()) $to = "teacher/index.php#/students/$eid"; break;
    case 'eleve': if ((int)q($pdo, 'SELECT eleve_id FROM utilisateurs WHERE id=?', [$uid])->fetchColumn() === $eid) $to = 'student/index.php#/card'; break;
  }
}
if (!$to) { log_a('qr_scan_refuse', $eid ? "eleve#$eid" : 'inconnu', 'echec'); deny(); }
log_a('qr_scan', "eleve#$eid"); header("Location: $to"); exit;
