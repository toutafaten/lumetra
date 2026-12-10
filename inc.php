<?php
// Connexion + session + utilitaires communs de l'admin web Lumetra
const DB_HOST = 'localhost', DB_NAME = 'lumetra', DB_USER = 'root', DB_PASS = '';
ini_set('session.use_strict_mode', '1');
session_set_cookie_params(['httponly' => true, 'samesite' => 'Lax']);
session_start();
$pdo = new PDO('mysql:host=' . DB_HOST . ';dbname=' . DB_NAME . ';charset=utf8mb4', DB_USER, DB_PASS,
  [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);

function jout($d, int $c = 200) { http_response_code($c); header('Content-Type: application/json; charset=utf-8'); echo json_encode($d, JSON_UNESCAPED_UNICODE); exit; }
function q(PDO $pdo, string $sql, array $p = []) { $s = $pdo->prepare($sql); $s->execute($p); return $s; }
function param(string $k, $def = '') {
  static $c = null; global $pdo;
  if ($c === null) { $c = []; foreach ($pdo->query('SELECT cle, valeur FROM parametres') as $r) $c[$r['cle']] = $r['valeur']; }
  return $c[$k] ?? $def;
}
function me() { return $_SESSION['u'] ?? null; }
function is_super(): bool { return (me()['role'] ?? '') === 'super_admin'; }
function sid(): int { return (int)(me()['etablissement_id'] ?? 0); }
function must_login(): array {
  $u = me(); if (!$u) jout(['error' => 'unauthenticated'], 401);
  if (time() - ($_SESSION['last'] ?? time()) > (int)param('session_minutes', 120) * 60) { session_destroy(); jout(['error' => 'unauthenticated'], 401); }
  $_SESSION['last'] = time(); return $u;
}
function csrf_check() {
  if ($_SERVER['REQUEST_METHOD'] !== 'GET' && !hash_equals($_SESSION['csrf'] ?? '', $_SERVER['HTTP_X_CSRF'] ?? '')) jout(['error' => 'csrf'], 403);
}
function inp(): array { static $b = null; if ($b === null) $b = $_POST ?: (json_decode(file_get_contents('php://input'), true) ?: []); return $b; }
function need(array $b, array $keys) { foreach ($keys as $k) if (!isset($b[$k]) || trim((string)$b[$k]) === '') jout(['error' => 'required'], 422); }
function nul($v) { return ($v === null || $v === '') ? null : $v; }
function log_a(string $action, string $obj = '', string $res = 'ok', ?int $uid = null) {
  global $pdo; q($pdo, 'INSERT INTO audit_log (utilisateur_id, action, objet, resultat, ip) VALUES (?,?,?,?,?)',
    [$uid ?? (me()['id'] ?? null), $action, $obj, $res, $_SERVER['REMOTE_ADDR'] ?? null]);
}
function like_f(array &$w, array &$p, array $cols, string $x) {
  if ($x === '') return;
  $w[] = '(' . implode(' OR ', array_map(fn($c) => "$c LIKE ?", $cols)) . ')';
  foreach ($cols as $_) $p[] = "%$x%";
}
function eq_f(array &$w, array &$p, string $col, $v) { if ($v === null || $v === '') return; $w[] = "$col=?"; $p[] = $v; }
function paged(PDO $pdo, string $select, string $from, array $p, string $order): array {
  $page = max(1, (int)($_GET['page'] ?? 1)); $per = 20;
  $total = (int)q($pdo, "SELECT COUNT(*) FROM $from", $p)->fetchColumn();
  $rows = q($pdo, "SELECT $select FROM $from ORDER BY $order LIMIT $per OFFSET " . (($page - 1) * $per), $p)->fetchAll();
  return ['rows' => $rows, 'total' => $total, 'page' => $page, 'per' => $per];
}
function csv_out(string $name, array $cols, array $rows) {
  header('Content-Type: text/csv; charset=utf-8'); header("Content-Disposition: attachment; filename=\"$name.csv\"");
  echo "\xEF\xBB\xBF"; $f = fopen('php://output', 'w'); fputcsv($f, $cols, ';');
  foreach ($rows as $r) fputcsv($f, array_map(fn($c) => $r[$c] ?? '', $cols), ';'); exit;
}
// Envoie une notification : crée la liste des destinataires
function deliver(PDO $pdo, int $nid) {
  $n = q($pdo, 'SELECT * FROM notifications WHERE id=?', [$nid])->fetch(); if (!$n) return;
  $w = "u.statut='actif'"; $p = [$nid];
  if ($n['etablissement_id']) { $w .= ' AND u.etablissement_id=?'; $p[] = $n['etablissement_id']; }
  switch ($n['cible']) {
    case 'enseignants': $w .= " AND u.role='enseignant'"; break;
    case 'eleves': $w .= " AND u.role='eleve'"; break;
    case 'ecole': $w .= ' AND u.etablissement_id=?'; $p[] = $n['cible_id']; break;
    case 'classe':
      $w .= " AND (u.eleve_id IN (SELECT eleve_id FROM inscriptions WHERE classe_id=? AND statut='en_cours') OR u.id=(SELECT enseignant_id FROM classes WHERE id=?))";
      array_push($p, $n['cible_id'], $n['cible_id']); break;
  }
  q($pdo, "INSERT IGNORE INTO notification_destinataires (notification_id, utilisateur_id) SELECT ?, u.id FROM utilisateurs u WHERE $w", $p);
  q($pdo, "UPDATE notifications SET statut='envoyee', envoyee_le=NOW() WHERE id=?", [$nid]);
}
function flush_scheduled(PDO $pdo) {
  foreach (q($pdo, "SELECT id FROM notifications WHERE statut='planifiee' AND planifiee_le<=NOW()")->fetchAll() as $r) deliver($pdo, (int)$r['id']);
}

// ---------- Carte d'étudiant numérique (QR code) ----------
// Le QR ne contient qu'un jeton aléatoire : il ouvre le profil uniquement pour un compte autorisé (voir scan.php).
function qr_token(PDO $pdo, int $eid, bool $force = false): string {
  $t = $force ? null : q($pdo, 'SELECT qr_token FROM eleves WHERE id=?', [$eid])->fetchColumn();
  if (!$t) { $t = bin2hex(random_bytes(12)); q($pdo, 'UPDATE eleves SET qr_token=? WHERE id=?', [$t, $eid]); }
  return $t;
}
function card_data(PDO $pdo, array $ids): array {
  if (!$ids) return [];
  $in = implode(',', array_map('intval', $ids));
  $rows = q($pdo, "SELECT el.id,el.code_lumetra,el.nom,el.prenom,COALESCE(el.photo,u.avatar) AS photo,i.annee_scolaire,i.cycle,i.niveau,e.nom AS ecole,e.wilaya,c.nom AS classe
    FROM eleves el LEFT JOIN utilisateurs u ON u.eleve_id=el.id
    LEFT JOIN inscriptions i ON i.eleve_id=el.id AND i.id=(SELECT MAX(id) FROM inscriptions WHERE eleve_id=el.id)
    LEFT JOIN etablissements e ON e.id=i.etablissement_id LEFT JOIN classes c ON c.id=i.classe_id WHERE el.id IN ($in) ORDER BY el.nom,el.prenom")->fetchAll();
  foreach ($rows as &$r) $r['token'] = qr_token($pdo, (int)$r['id']); unset($r);
  return $rows;
}
function photo_upload(PDO $pdo, int $eid): ?string {
  if (empty($_FILES['photo']['name']) || $_FILES['photo']['error'] !== UPLOAD_ERR_OK) return null;
  $ext = strtolower(pathinfo($_FILES['photo']['name'], PATHINFO_EXTENSION));
  if (!in_array($ext, ['png', 'jpg', 'jpeg', 'webp']) || $_FILES['photo']['size'] > 2 * 1024 * 1024) jout(['error' => 'bad_file'], 422);
  $dir = __DIR__ . '/uploads/avatars'; if (!is_dir($dir)) mkdir($dir, 0755, true);
  $f = bin2hex(random_bytes(10)) . '.' . $ext; move_uploaded_file($_FILES['photo']['tmp_name'], "$dir/$f");
  q($pdo, 'UPDATE eleves SET photo=? WHERE id=?', [$f, $eid]); return $f;
}
