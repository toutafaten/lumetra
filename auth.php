<?php
require 'inc.php';
$a = $_GET['a'] ?? '';
if ($a === 'logout' && $_SERVER['REQUEST_METHOD'] === 'POST') {
  csrf_check(); log_a('web_logout'); session_destroy(); jout(['ok' => true]);
}
if ($a === 'register' && $_SERVER['REQUEST_METHOD'] === 'POST') {   // inscription d'un élève : code Lumetra + date de naissance
  $b = inp(); $ip = $_SERVER['REMOTE_ADDR'] ?? '';
  if ((int)q($pdo, "SELECT COUNT(*) FROM audit_log WHERE action='web_register' AND resultat='echec' AND ip=? AND cree_le > DATE_SUB(NOW(), INTERVAL 15 MINUTE)", [$ip])->fetchColumn() >= 8) jout(['error' => 'locked'], 429);
  need($b, ['nom', 'email', 'password', 'code', 'date_naissance']);
  if (!filter_var($b['email'], FILTER_VALIDATE_EMAIL)) jout(['error' => 'required'], 422);
  if (strlen($b['password']) < (int)param('password_min', 6)) jout(['error' => 'pwd_short'], 422);
  $s = q($pdo, "SELECT el.id,(SELECT etablissement_id FROM inscriptions WHERE eleve_id=el.id ORDER BY id DESC LIMIT 1) AS etab FROM eleves el WHERE el.code_lumetra=? AND el.date_naissance=? AND el.statut<>'interrompu'", [strtoupper(trim($b['code'])), $b['date_naissance']])->fetch();
  if (!$s) { log_a('web_register', trim($b['email']), 'echec'); jout(['error' => 'student_not_found'], 404); }
  try { q($pdo, "INSERT INTO utilisateurs (etablissement_id,nom,email,mot_de_passe,role,statut,eleve_id) VALUES (?,?,?,?, 'eleve','actif',?)", [$s['etab'], trim($b['nom']), strtolower(trim($b['email'])), password_hash($b['password'], PASSWORD_DEFAULT), $s['id']]); }
  catch (PDOException $x) { jout(['error' => $x->getCode() == 23000 ? 'exists' : 'server'], 409); }
  log_a('web_register', trim($b['email']), 'ok', (int)$pdo->lastInsertId()); jout(['ok' => true], 201);
}
if ($a === 'login' && $_SERVER['REQUEST_METHOD'] === 'POST') {
  $b = inp(); $email = strtolower(trim($b['email'] ?? '')); $pwd = (string)($b['password'] ?? '');
  $max = (int)param('max_attempts', 5);
  $fails = (int)q($pdo, "SELECT COUNT(*) FROM audit_log WHERE action='web_login' AND resultat='echec' AND objet=? AND cree_le > DATE_SUB(NOW(), INTERVAL 15 MINUTE)", [$email])->fetchColumn();
  if ($fails >= $max) jout(['error' => 'locked'], 429);
  $u = q($pdo, 'SELECT * FROM utilisateurs WHERE email=?', [$email])->fetch();
  if ($u && password_verify($pwd, $u['mot_de_passe']) && $u['statut'] === 'en_attente') jout(['error' => 'pending'], 403);
  if (!$u || !password_verify($pwd, $u['mot_de_passe']) || $u['statut'] !== 'actif') {
    log_a('web_login', $email, 'echec', $u['id'] ?? null); jout(['error' => 'invalid_login'], 401);
  }
  if (!in_array($u['role'], ['super_admin', 'admin', 'enseignant', 'eleve'])) { log_a('web_login', $email, 'echec', $u['id']); jout(['error' => 'forbidden_role'], 403); }
  session_regenerate_id(true);
  $_SESSION['u'] = ['id' => (int)$u['id'], 'nom' => $u['nom'], 'email' => $u['email'], 'role' => $u['role'], 'etablissement_id' => $u['etablissement_id']];
  $_SESSION['csrf'] = bin2hex(random_bytes(16)); $_SESSION['last'] = time();
  q($pdo, 'UPDATE utilisateurs SET derniere_connexion=NOW() WHERE id=?', [$u['id']]);
  log_a('web_login', $email, 'ok'); jout(['ok' => true, 'role' => $u['role']]);
}
jout(['error' => 'forbidden'], 405);
