<?php
// API JSON de l'admin web. Super admin = toute la plateforme ; admin = son établissement uniquement.
require 'inc.php';
$u = must_login(); csrf_check();
if (!in_array($u['role'], ['super_admin', 'admin'])) jout(['error' => 'forbidden'], 403);
flush_scheduled($pdo);
$r = $_GET['r'] ?? ''; $m = $_SERVER['REQUEST_METHOD']; $id = (int)($_GET['id'] ?? 0); $a = $_GET['a'] ?? ''; $b = inp();
$super = is_super(); $sid = sid();
$E = $super ? '1=1' : "e.id=$sid";   // filtre établissement (alias e)

function only_super() { if (!is_super()) jout(['error' => 'forbidden'], 403); }
function school_ok($eid) { if (!is_super() && (int)$eid !== sid()) jout(['error' => 'forbidden'], 403); }
function pick_school(array $b): int { return is_super() ? (int)($b['etablissement_id'] ?? 0) : sid(); }
function months(int $n = 6): array { $o = []; for ($i = $n - 1; $i >= 0; $i--) $o[] = date('Y-m', strtotime("first day of -$i month")); return $o; }
function series(array $rows, array $labels): array { $m = []; foreach ($rows as $x) $m[$x['ym']] = (float)$x['n']; return array_map(fn($l) => $m[$l] ?? 0, $labels); }
function next_level(string $c, int $n) {
  $max = ['primaire' => 5, 'moyen' => 4, 'secondaire' => 3]; $nx = ['primaire' => 'moyen', 'moyen' => 'secondaire'];
  if ($n < $max[$c]) return [$c, $n + 1]; return isset($nx[$c]) ? [$nx[$c], 1] : null;
}
function ids($v): array { return array_values(array_unique(array_filter(array_map('intval', (array)$v)))); }
$cycles = ['primaire', 'moyen', 'secondaire'];

switch ($r) {

// ---------------------------------------------------------------- listes de référence
case 'lookups':
  jout([
    'schools' => q($pdo, 'SELECT id,nom,wilaya,cycle,statut FROM etablissements e WHERE ' . $E . ' ORDER BY nom')->fetchAll(),
    'wilayas' => q($pdo, 'SELECT DISTINCT wilaya FROM etablissements e WHERE ' . $E . ' AND wilaya IS NOT NULL ORDER BY wilaya')->fetchAll(PDO::FETCH_COLUMN),
    'subjects' => q($pdo, 'SELECT * FROM matieres ORDER BY id')->fetchAll(),
    'classes' => q($pdo, 'SELECT c.id,c.nom,c.etablissement_id,c.cycle,c.niveau,c.enseignant_id FROM classes c JOIN etablissements e ON e.id=c.etablissement_id WHERE ' . $E . ' ORDER BY c.cycle,c.niveau,c.nom')->fetchAll(),
    'teachers' => q($pdo, "SELECT u.id,u.nom,u.etablissement_id FROM utilisateurs u LEFT JOIN etablissements e ON e.id=u.etablissement_id WHERE u.role='enseignant' AND u.statut='actif' AND $E ORDER BY u.nom")->fetchAll(),
    'years' => q($pdo, 'SELECT * FROM annees_scolaires ORDER BY libelle DESC')->fetchAll(),
    'levels' => q($pdo, 'SELECT * FROM niveaux ORDER BY ordre')->fetchAll(),
    'settings' => ['current_year' => param('current_year'), 'password_min' => param('password_min', 6)],
  ]);

// ---------------------------------------------------------------- tableau de bord
case 'dashboard':
  $one = fn($sql) => (int)q($pdo, $sql)->fetchColumn();
  $mo = months(); $since = date('Y-m-01', strtotime('-5 months'));
  $ser = fn($sql) => series(q($pdo, $sql, [$since])->fetchAll(), $mo);
  jout([
    'stats' => [
      'schools' => $one("SELECT COUNT(*) FROM etablissements e WHERE $E"),
      'students' => $one("SELECT COUNT(DISTINCT i.eleve_id) FROM inscriptions i JOIN etablissements e ON e.id=i.etablissement_id WHERE $E AND i.statut='en_cours'"),
      'teachers' => $one("SELECT COUNT(*) FROM utilisateurs u LEFT JOIN etablissements e ON e.id=u.etablissement_id WHERE u.role='enseignant' AND u.statut='actif' AND $E"),
      'exercises' => $one("SELECT COUNT(*) FROM evaluations ev JOIN utilisateurs u ON u.id=ev.enseignant_id LEFT JOIN etablissements e ON e.id=u.etablissement_id WHERE $E"),
    ],
    'months' => $mo,
    'series' => [
      'students' => $ser("SELECT DATE_FORMAT(el.cree_le,'%Y-%m') ym, COUNT(*) n FROM eleves el JOIN inscriptions i ON i.eleve_id=el.id AND i.id=(SELECT MAX(id) FROM inscriptions WHERE eleve_id=el.id) JOIN etablissements e ON e.id=i.etablissement_id WHERE $E AND el.cree_le>=? GROUP BY ym"),
      'teachers' => $ser("SELECT DATE_FORMAT(u.cree_le,'%Y-%m') ym, COUNT(*) n FROM utilisateurs u LEFT JOIN etablissements e ON e.id=u.etablissement_id WHERE u.role='enseignant' AND $E AND u.cree_le>=? GROUP BY ym"),
      'schools' => $ser("SELECT DATE_FORMAT(e.cree_le,'%Y-%m') ym, COUNT(*) n FROM etablissements e WHERE $E AND e.cree_le>=? GROUP BY ym"),
      'exercises' => $ser("SELECT DATE_FORMAT(ev.cree_le,'%Y-%m') ym, COUNT(*) n FROM evaluations ev JOIN utilisateurs u ON u.id=ev.enseignant_id LEFT JOIN etablissements e ON e.id=u.etablissement_id WHERE $E AND ev.cree_le>=? GROUP BY ym"),
    ],
    'activity' => q($pdo, "SELECT a.action,a.objet,a.resultat,a.cree_le,u.nom FROM audit_log a LEFT JOIN utilisateurs u ON u.id=a.utilisateur_id LEFT JOIN etablissements e ON e.id=u.etablissement_id WHERE $E ORDER BY a.id DESC LIMIT 8")->fetchAll(),
  ]);

case 'alerts':
  $f = $super ? '' : " AND u.etablissement_id=$sid";
  $t1 = (int)q($pdo, "SELECT COUNT(*) FROM utilisateurs u WHERE u.role='enseignant' AND u.statut='en_attente'$f")->fetchColumn();
  $t2 = (int)q($pdo, "SELECT COUNT(*) FROM transferts t WHERE t.statut='en_attente'" . ($super ? '' : " AND (t.etab_source=$sid OR t.etab_destination=$sid)"))->fetchColumn();
  $t3 = $super ? (int)q($pdo, "SELECT COUNT(*) FROM audit_log WHERE action='web_login' AND resultat='echec' AND cree_le > DATE_SUB(NOW(), INTERVAL 1 DAY)")->fetchColumn() : 0;
  jout(['pending_teachers' => $t1, 'pending_transfers' => $t2, 'failed_logins' => $t3]);

case 'search':
  $x = trim($_GET['q'] ?? ''); if (strlen($x) < 2) jout(['students' => [], 'teachers' => [], 'schools' => []]); $l = "%$x%";
  jout([
    'students' => q($pdo, "SELECT el.id,el.prenom,el.nom,el.code_lumetra FROM eleves el JOIN inscriptions i ON i.eleve_id=el.id AND i.id=(SELECT MAX(id) FROM inscriptions WHERE eleve_id=el.id) JOIN etablissements e ON e.id=i.etablissement_id WHERE $E AND (el.nom LIKE ? OR el.prenom LIKE ? OR el.code_lumetra LIKE ?) LIMIT 5", [$l, $l, $l])->fetchAll(),
    'teachers' => q($pdo, "SELECT u.id,u.nom,u.email FROM utilisateurs u LEFT JOIN etablissements e ON e.id=u.etablissement_id WHERE u.role='enseignant' AND $E AND (u.nom LIKE ? OR u.email LIKE ?) LIMIT 5", [$l, $l])->fetchAll(),
    'schools' => q($pdo, "SELECT e.id,e.nom,e.wilaya FROM etablissements e WHERE $E AND (e.nom LIKE ? OR e.code LIKE ?) LIMIT 5", [$l, $l])->fetchAll(),
  ]);

// ---------------------------------------------------------------- établissements
case 'schools':
  if ($m === 'GET' && $id) {
    school_ok($id);
    $s = q($pdo, 'SELECT * FROM etablissements WHERE id=?', [$id])->fetch(); if (!$s) jout(['error' => 'not_found'], 404);
    jout([
      'school' => $s,
      'teachers' => q($pdo, "SELECT id,nom,email,specialite,statut FROM utilisateurs WHERE etablissement_id=? AND role='enseignant' AND statut<>'desactive' ORDER BY nom", [$id])->fetchAll(),
      'students' => q($pdo, "SELECT el.id,el.prenom,el.nom,el.code_lumetra,i.cycle,i.niveau,c.nom AS classe FROM inscriptions i JOIN eleves el ON el.id=i.eleve_id LEFT JOIN classes c ON c.id=i.classe_id WHERE i.etablissement_id=? AND i.statut='en_cours' ORDER BY el.nom LIMIT 100", [$id])->fetchAll(),
      'classes' => q($pdo, "SELECT c.id,c.nom,c.cycle,c.niveau,t.nom AS enseignant,(SELECT COUNT(*) FROM inscriptions i WHERE i.classe_id=c.id AND i.statut='en_cours') nb_eleves FROM classes c LEFT JOIN utilisateurs t ON t.id=c.enseignant_id WHERE c.etablissement_id=? ORDER BY c.cycle,c.niveau,c.nom", [$id])->fetchAll(),
      'levels' => q($pdo, "SELECT cycle,niveau,COUNT(*) n FROM inscriptions WHERE etablissement_id=? AND statut='en_cours' GROUP BY cycle,niveau ORDER BY cycle,niveau", [$id])->fetchAll(),
      'perf' => q($pdo, "SELECT ev.matiere, ROUND(AVG(ev.note),1) avg, COUNT(*) n FROM evaluations ev JOIN inscriptions i ON i.eleve_id=ev.eleve_id AND i.id=(SELECT MAX(id) FROM inscriptions WHERE eleve_id=ev.eleve_id) WHERE i.etablissement_id=? GROUP BY ev.matiere", [$id])->fetchAll(),
      'activity' => q($pdo, "SELECT a.action,a.objet,a.resultat,a.cree_le,u.nom FROM audit_log a JOIN utilisateurs u ON u.id=a.utilisateur_id WHERE u.etablissement_id=? ORDER BY a.id DESC LIMIT 15", [$id])->fetchAll(),
    ]);
  }
  if ($m === 'GET') {
    $w = ['1=1']; $p = [];
    if (!$super) { $w[] = 'e.id=?'; $p[] = $sid; }
    like_f($w, $p, ['e.nom', 'e.code', 'e.commune'], trim($_GET['q'] ?? ''));
    foreach (['wilaya', 'cycle', 'statut'] as $f) eq_f($w, $p, "e.$f", $_GET[$f] ?? '');
    jout(paged($pdo, "e.*, (SELECT COUNT(*) FROM inscriptions i WHERE i.etablissement_id=e.id AND i.statut='en_cours') nb_eleves, (SELECT COUNT(*) FROM utilisateurs u WHERE u.etablissement_id=e.id AND u.role='enseignant' AND u.statut='actif') nb_enseignants", 'etablissements e WHERE ' . implode(' AND ', $w), $p, 'e.nom'));
  }
  if ($m === 'POST' && $id && in_array($a, ['suspend', 'activate'])) {
    only_super(); q($pdo, 'UPDATE etablissements SET statut=? WHERE id=?', [$a === 'suspend' ? 'inactif' : 'actif', $id]); log_a("ecole_$a", "ecole#$id"); jout(['ok' => true]);
  }
  if ($m === 'POST') {
    only_super(); need($b, ['nom']);
    q($pdo, 'INSERT INTO etablissements (nom,code,wilaya,commune,cycle,type,statut) VALUES (?,?,?,?,?,?,?)',
      [trim($b['nom']), nul($b['code'] ?? null), nul($b['wilaya'] ?? null), nul($b['commune'] ?? null), in_array($b['cycle'] ?? '', $cycles) ? $b['cycle'] : 'secondaire', $b['type'] ?? 'public', ($b['statut'] ?? 'actif') === 'inactif' ? 'inactif' : 'actif']);
    log_a('ecole_creee', trim($b['nom'])); jout(['id' => $pdo->lastInsertId()], 201);
  }
  if ($m === 'PUT') {
    school_ok($id); need($b, ['nom']);
    q($pdo, 'UPDATE etablissements SET nom=?,code=?,wilaya=?,commune=?,cycle=?,type=? WHERE id=?',
      [trim($b['nom']), nul($b['code'] ?? null), nul($b['wilaya'] ?? null), nul($b['commune'] ?? null), in_array($b['cycle'] ?? '', $cycles) ? $b['cycle'] : 'secondaire', $b['type'] ?? 'public', $id]);
    log_a('ecole_modifiee', "ecole#$id"); jout(['ok' => true]);
  }
  break;

// ---------------------------------------------------------------- utilisateurs
case 'users':
  $roles = $super ? ['super_admin', 'admin', 'direction', 'enseignant'] : ['admin', 'direction', 'enseignant'];
  if ($m === 'GET') {
    $w = ["u.statut<>'desactive'"]; $p = [];
    if (!$super) { $w[] = 'u.etablissement_id=?'; $p[] = $sid; }
    like_f($w, $p, ['u.nom', 'u.email', 'u.id'], trim($_GET['q'] ?? ''));
    eq_f($w, $p, 'u.role', $_GET['role'] ?? ''); eq_f($w, $p, 'u.statut', $_GET['statut'] ?? '');
    jout(paged($pdo, 'u.id,u.nom,u.email,u.role,u.statut,u.derniere_connexion,u.cree_le,u.etablissement_id,e.nom AS ecole', 'utilisateurs u LEFT JOIN etablissements e ON e.id=u.etablissement_id WHERE ' . implode(' AND ', $w), $p, 'u.nom'));
  }
  if ($m === 'POST' && !$id) {
    need($b, ['nom', 'email', 'password', 'role']);
    if (!in_array($b['role'], $roles) || !filter_var($b['email'], FILTER_VALIDATE_EMAIL)) jout(['error' => 'required'], 422);
    if (strlen($b['password']) < (int)param('password_min', 6)) jout(['error' => 'pwd_short'], 422);
    $eid = $b['role'] === 'super_admin' ? null : pick_school($b);
    try { q($pdo, 'INSERT INTO utilisateurs (etablissement_id,nom,email,mot_de_passe,role,statut) VALUES (?,?,?,?,?,?)', [$eid, trim($b['nom']), trim($b['email']), password_hash($b['password'], PASSWORD_DEFAULT), $b['role'], 'actif']); }
    catch (PDOException $x) { jout(['error' => $x->getCode() == 23000 ? 'exists' : 'server'], 409); }
    log_a('compte_cree', $b['email']); jout(['id' => $pdo->lastInsertId()], 201);
  }
  // actions sur un compte existant
  $t = q($pdo, 'SELECT * FROM utilisateurs WHERE id=?', [$id])->fetch(); if (!$t) jout(['error' => 'not_found'], 404);
  if (!$super && ((int)$t['etablissement_id'] !== $sid || $t['role'] === 'super_admin')) jout(['error' => 'forbidden'], 403);
  if ($m === 'POST' && $a === 'reset') {
    $tmp = substr(bin2hex(random_bytes(6)), 0, 10);
    q($pdo, 'UPDATE utilisateurs SET mot_de_passe=?, api_token=NULL WHERE id=?', [password_hash($tmp, PASSWORD_DEFAULT), $id]);
    log_a('mot_de_passe_reinitialise', "user#$id"); jout(['temp' => $tmp]);
  }
  if ($m === 'PUT') {
    need($b, ['nom', 'email', 'role', 'statut']);
    if ($id === (int)$u['id'] && ($b['role'] !== $t['role'] || $b['statut'] !== 'actif')) jout(['error' => 'forbidden'], 403);
    if (!in_array($b['role'], $t['role'] === 'eleve' ? ['eleve'] : $roles) || !in_array($b['statut'], ['actif', 'suspendu', 'en_attente'])) jout(['error' => 'required'], 422);
    try { q($pdo, 'UPDATE utilisateurs SET nom=?,email=?,role=?,statut=?,etablissement_id=? WHERE id=?', [trim($b['nom']), trim($b['email']), $b['role'], $b['statut'], $super && $b['role'] !== 'super_admin' ? nul($b['etablissement_id'] ?? $t['etablissement_id']) : $t['etablissement_id'], $id]); }
    catch (PDOException $x) { jout(['error' => $x->getCode() == 23000 ? 'exists' : 'server'], 409); }
    if ($b['statut'] !== 'actif') q($pdo, 'UPDATE utilisateurs SET api_token=NULL WHERE id=?', [$id]);
    log_a('compte_modifie', "user#$id"); jout(['ok' => true]);
  }
  break;

// ---------------------------------------------------------------- élèves
case 'students':
  $sel = 'el.id,el.code_lumetra,el.nom,el.prenom,el.sexe,el.date_naissance,el.statut,i.annee_scolaire,i.cycle,i.niveau,i.classe_id,e.id AS etablissement_id,e.nom AS ecole,e.wilaya,c.nom AS classe';
  $from = 'eleves el JOIN inscriptions i ON i.eleve_id=el.id AND i.id=(SELECT MAX(id) FROM inscriptions WHERE eleve_id=el.id) JOIN etablissements e ON e.id=i.etablissement_id LEFT JOIN classes c ON c.id=i.classe_id';
  if ($m === 'GET' && $id) {
    $el = q($pdo, "SELECT el.*,i.etablissement_id AS etab_id,i.annee_scolaire,i.cycle,i.niveau,i.classe_id,e.nom AS ecole,e.wilaya,c.nom AS classe,t.nom AS enseignant FROM $from LEFT JOIN utilisateurs t ON t.id=c.enseignant_id WHERE el.id=?", [$id])->fetch();
    if (!$el) jout(['error' => 'not_found'], 404); school_ok($el['etab_id']);
    log_a('eleve_consulte', "eleve#$id");   // l'accès à un dossier est tracé
    $yr = "CASE WHEN MONTH(ev.cree_le)>=9 THEN CONCAT(YEAR(ev.cree_le),'/',YEAR(ev.cree_le)+1) ELSE CONCAT(YEAR(ev.cree_le)-1,'/',YEAR(ev.cree_le)) END";
    jout([
      'student' => $el,
      'school_history' => q($pdo, 'SELECT i.annee_scolaire,i.cycle,i.niveau,i.statut,e.nom AS ecole,e.wilaya FROM inscriptions i JOIN etablissements e ON e.id=i.etablissement_id WHERE i.eleve_id=? ORDER BY i.id', [$id])->fetchAll(),
      'academic_history' => q($pdo, "SELECT $yr AS annee, ROUND(AVG(ev.note),1) avg, COUNT(*) n FROM evaluations ev WHERE ev.eleve_id=? GROUP BY annee ORDER BY annee", [$id])->fetchAll(),
      'subjects' => q($pdo, 'SELECT matiere, ROUND(AVG(note),1) avg, COUNT(*) n FROM evaluations WHERE eleve_id=? GROUP BY matiere ORDER BY avg DESC', [$id])->fetchAll(),
      'skills' => q($pdo, "SELECT DATE_FORMAT(cree_le,'%Y-%m') ym, ROUND(AVG(note),1) n FROM evaluations WHERE eleve_id=? GROUP BY ym ORDER BY ym", [$id])->fetchAll(),
      'ai' => q($pdo, 'SELECT type, COUNT(*) n FROM suggestions_ia WHERE eleve_id=? GROUP BY type', [$id])->fetchAll(),
      'exercises' => q($pdo, 'SELECT ev.matiere,ev.note,ev.commentaire,ev.cree_le,u.nom AS enseignant FROM evaluations ev JOIN utilisateurs u ON u.id=ev.enseignant_id WHERE ev.eleve_id=? ORDER BY ev.cree_le DESC LIMIT 60', [$id])->fetchAll(),
    ]);
  }
  if ($m === 'GET') {
    $w = ['1=1']; $p = [];
    if (!$super) { $w[] = 'e.id=?'; $p[] = $sid; }
    like_f($w, $p, ['el.nom', 'el.prenom', 'el.code_lumetra'], trim($_GET['q'] ?? ''));
    eq_f($w, $p, 'e.id', $_GET['etab'] ?? ''); eq_f($w, $p, 'e.wilaya', $_GET['wilaya'] ?? ''); eq_f($w, $p, 'i.cycle', $_GET['cycle'] ?? '');
    eq_f($w, $p, 'i.niveau', $_GET['niveau'] ?? ''); eq_f($w, $p, 'i.classe_id', $_GET['classe'] ?? ''); eq_f($w, $p, 'i.annee_scolaire', $_GET['annee'] ?? ''); eq_f($w, $p, 'el.statut', $_GET['statut'] ?? '');
    if (($_GET['format'] ?? '') === 'csv') {
      $rows = q($pdo, "SELECT $sel FROM $from WHERE " . implode(' AND ', $w) . ' ORDER BY el.nom LIMIT 5000', $p)->fetchAll();
      log_a('export_eleves', count($rows) . ' lignes');
      csv_out('students', ['code_lumetra', 'nom', 'prenom', 'sexe', 'date_naissance', 'ecole', 'wilaya', 'cycle', 'niveau', 'classe', 'annee_scolaire', 'statut'], $rows);
    }
    jout(paged($pdo, $sel, "$from WHERE " . implode(' AND ', $w), $p, 'el.nom, el.prenom'));
  }
  if ($m === 'POST' && $id && $a === 'archive') {
    $c = q($pdo, 'SELECT etablissement_id FROM inscriptions WHERE eleve_id=? ORDER BY id DESC LIMIT 1', [$id])->fetchColumn(); school_ok($c);
    q($pdo, "UPDATE eleves SET statut='interrompu' WHERE id=?", [$id]); log_a('eleve_archive', "eleve#$id"); jout(['ok' => true]);
  }
  if ($m === 'POST' || $m === 'PUT') {
    need($b, ['nom', 'prenom', 'annee_scolaire', 'cycle', 'niveau']);
    $eid = pick_school($b); school_ok($eid);
    if (!q($pdo, 'SELECT 1 FROM etablissements WHERE id=?', [$eid])->fetch() || !in_array($b['cycle'], $cycles)) jout(['error' => 'required'], 422);
    $cl = nul($b['classe_id'] ?? null);
    if ($cl && !q($pdo, 'SELECT 1 FROM classes WHERE id=? AND etablissement_id=?', [$cl, $eid])->fetch()) jout(['error' => 'forbidden'], 403);
    $sx = in_array($b['sexe'] ?? '', ['F', 'M']) ? $b['sexe'] : null;
    if ($m === 'POST') {
      $pdo->beginTransaction();
      q($pdo, 'INSERT INTO eleves (code_lumetra,nom,prenom,date_naissance,sexe) VALUES (?,?,?,?,?)', ['TMP' . uniqid(), trim($b['nom']), trim($b['prenom']), nul($b['date_naissance'] ?? null), $sx]);
      $nid = (int)$pdo->lastInsertId();
      q($pdo, 'UPDATE eleves SET code_lumetra=? WHERE id=?', [sprintf('LUM-%05d', $nid), $nid]);
      q($pdo, 'INSERT INTO inscriptions (eleve_id,etablissement_id,classe_id,annee_scolaire,cycle,niveau) VALUES (?,?,?,?,?,?)', [$nid, $eid, $cl, $b['annee_scolaire'], $b['cycle'], (int)$b['niveau']]);
      $pdo->commit(); log_a('eleve_cree', "eleve#$nid"); jout(['id' => $nid], 201);
    }
    $c = q($pdo, 'SELECT etablissement_id FROM inscriptions WHERE eleve_id=? ORDER BY id DESC LIMIT 1', [$id])->fetchColumn(); school_ok($c);
    q($pdo, 'UPDATE eleves SET nom=?,prenom=?,date_naissance=?,sexe=? WHERE id=?', [trim($b['nom']), trim($b['prenom']), nul($b['date_naissance'] ?? null), $sx, $id]);
    q($pdo, 'UPDATE inscriptions SET etablissement_id=?,classe_id=?,annee_scolaire=?,cycle=?,niveau=? WHERE id=(SELECT mx FROM (SELECT MAX(id) mx FROM inscriptions WHERE eleve_id=?) t)', [$eid, $cl, $b['annee_scolaire'], $b['cycle'], (int)$b['niveau'], $id]);
    log_a('eleve_modifie', "eleve#$id"); jout(['ok' => true]);
  }
  break;

// ---------------------------------------------------------------- enseignants
case 'teachers':
  if ($m === 'GET') {
    $w = ["u.role='enseignant'", "u.statut<>'desactive'"]; $p = [];
    if (!$super) { $w[] = 'u.etablissement_id=?'; $p[] = $sid; }
    like_f($w, $p, ['u.nom', 'u.email', 'u.specialite'], trim($_GET['q'] ?? ''));
    eq_f($w, $p, 'u.etablissement_id', $_GET['etab'] ?? ''); eq_f($w, $p, 'u.statut', $_GET['statut'] ?? '');
    jout(paged($pdo, "u.id,u.nom,u.email,u.specialite,u.statut,u.cree_le,u.derniere_connexion,u.etablissement_id,e.nom AS ecole,
      (SELECT GROUP_CONCAT(c.nom ORDER BY c.nom SEPARATOR ', ') FROM classes c WHERE c.enseignant_id=u.id) AS classes,
      (SELECT GROUP_CONCAT(c.id) FROM classes c WHERE c.enseignant_id=u.id) AS classe_ids,
      (SELECT GROUP_CONCAT(em.matiere_id) FROM enseignant_matieres em WHERE em.enseignant_id=u.id) AS matiere_ids,
      (SELECT COUNT(*) FROM inscriptions i JOIN classes c ON c.id=i.classe_id WHERE c.enseignant_id=u.id AND i.statut='en_cours') AS nb_eleves,
      (SELECT COUNT(*) FROM evaluations ev WHERE ev.enseignant_id=u.id) AS nb_eval", 'utilisateurs u LEFT JOIN etablissements e ON e.id=u.etablissement_id WHERE ' . implode(' AND ', $w), $p, 'u.nom'));
  }
  $sync = function (int $tid, int $eid) use ($pdo, $b) {
    if (isset($b['matiere_ids'])) { q($pdo, 'DELETE FROM enseignant_matieres WHERE enseignant_id=?', [$tid]); foreach (ids($b['matiere_ids']) as $mid) q($pdo, 'INSERT IGNORE INTO enseignant_matieres VALUES (?,?)', [$tid, $mid]); }
    if (isset($b['classe_ids'])) { q($pdo, 'UPDATE classes SET enseignant_id=NULL WHERE enseignant_id=?', [$tid]); foreach (ids($b['classe_ids']) as $cid) q($pdo, 'UPDATE classes SET enseignant_id=? WHERE id=? AND etablissement_id=?', [$tid, $cid, $eid]); }
  };
  if ($m === 'POST' && !$id) {
    need($b, ['nom', 'email', 'password']); $eid = pick_school($b); school_ok($eid);
    if (!filter_var($b['email'], FILTER_VALIDATE_EMAIL) || !$eid) jout(['error' => 'required'], 422);
    if (strlen($b['password']) < (int)param('password_min', 6)) jout(['error' => 'pwd_short'], 422);
    try { q($pdo, "INSERT INTO utilisateurs (etablissement_id,nom,email,mot_de_passe,role,statut,specialite) VALUES (?,?,?,?, 'enseignant',?,?)", [$eid, trim($b['nom']), trim($b['email']), password_hash($b['password'], PASSWORD_DEFAULT), in_array($b['statut'] ?? '', ['actif', 'suspendu', 'en_attente']) ? $b['statut'] : 'actif', nul($b['specialite'] ?? null)]); }
    catch (PDOException $x) { jout(['error' => $x->getCode() == 23000 ? 'exists' : 'server'], 409); }
    $tid = (int)$pdo->lastInsertId(); $sync($tid, $eid); log_a('enseignant_cree', "user#$tid"); jout(['id' => $tid], 201);
  }
  $t = q($pdo, "SELECT * FROM utilisateurs WHERE id=? AND role='enseignant'", [$id])->fetch(); if (!$t) jout(['error' => 'not_found'], 404); school_ok($t['etablissement_id']);
  if ($m === 'POST' && $a === 'status') {
    $ns = in_array($b['statut'] ?? '', ['actif', 'suspendu']) ? $b['statut'] : 'suspendu';
    q($pdo, 'UPDATE utilisateurs SET statut=?, api_token=IF(?="actif", api_token, NULL) WHERE id=?', [$ns, $ns, $id]); log_a("enseignant_$ns", "user#$id"); jout(['ok' => true]);
  }
  if ($m === 'PUT') {
    need($b, ['nom', 'email']); $eid = $super ? (int)($b['etablissement_id'] ?? $t['etablissement_id']) : $sid;
    try { q($pdo, 'UPDATE utilisateurs SET nom=?,email=?,specialite=?,etablissement_id=?,statut=? WHERE id=?', [trim($b['nom']), trim($b['email']), nul($b['specialite'] ?? null), $eid, in_array($b['statut'] ?? '', ['actif', 'suspendu', 'en_attente']) ? $b['statut'] : $t['statut'], $id]); }
    catch (PDOException $x) { jout(['error' => $x->getCode() == 23000 ? 'exists' : 'server'], 409); }
    $sync($id, $eid); log_a('enseignant_modifie', "user#$id"); jout(['ok' => true]);
  }
  break;

// ---------------------------------------------------------------- structure académique
case 'structure':
  jout([
    'levels' => q($pdo, 'SELECT * FROM niveaux ORDER BY ordre')->fetchAll(),
    'years' => q($pdo, 'SELECT * FROM annees_scolaires ORDER BY libelle DESC')->fetchAll(),
    'classes' => q($pdo, "SELECT c.*,e.nom AS ecole,t.nom AS enseignant,(SELECT COUNT(*) FROM inscriptions i WHERE i.classe_id=c.id AND i.statut='en_cours') nb_eleves FROM classes c JOIN etablissements e ON e.id=c.etablissement_id LEFT JOIN utilisateurs t ON t.id=c.enseignant_id WHERE $E ORDER BY e.nom,c.cycle,c.niveau,c.nom")->fetchAll(),
  ]);

case 'levels':
  only_super(); need($b, ['cycle', 'numero', 'code', 'libelle', 'ordre']);
  if (!in_array($b['cycle'], $cycles)) jout(['error' => 'required'], 422);
  try {
    if ($m === 'POST') q($pdo, 'INSERT INTO niveaux (cycle,numero,code,libelle,ordre) VALUES (?,?,?,?,?)', [$b['cycle'], (int)$b['numero'], $b['code'], $b['libelle'], (int)$b['ordre']]);
    else q($pdo, 'UPDATE niveaux SET cycle=?,numero=?,code=?,libelle=?,ordre=? WHERE id=?', [$b['cycle'], (int)$b['numero'], $b['code'], $b['libelle'], (int)$b['ordre'], $id]);
  } catch (PDOException $x) { jout(['error' => 'exists'], 409); }
  log_a('niveau_modifie', $b['code']); jout(['ok' => true]);

case 'years':
  only_super();
  if ($m === 'POST' && $a === 'current') {
    $y = q($pdo, 'SELECT libelle FROM annees_scolaires WHERE id=?', [$id])->fetchColumn(); if (!$y) jout(['error' => 'not_found'], 404);
    q($pdo, 'UPDATE annees_scolaires SET courante=(id=?)', [$id]); q($pdo, "INSERT INTO parametres VALUES ('current_year',?) ON DUPLICATE KEY UPDATE valeur=VALUES(valeur)", [$y]);
    log_a('annee_courante', $y); jout(['ok' => true]);
  }
  need($b, ['libelle']); if (!preg_match('/^\d{4}\/\d{4}$/', $b['libelle'])) jout(['error' => 'required'], 422);
  try { q($pdo, 'INSERT INTO annees_scolaires (libelle,date_debut,date_fin,courante) VALUES (?,?,?,0)', [$b['libelle'], nul($b['date_debut'] ?? null), nul($b['date_fin'] ?? null)]); }
  catch (PDOException $x) { jout(['error' => 'exists'], 409); }
  $nid = $pdo->lastInsertId();
  if (($b['courante'] ?? '0') === '1') { q($pdo, 'UPDATE annees_scolaires SET courante=(id=?)', [$nid]); q($pdo, "INSERT INTO parametres VALUES ('current_year',?) ON DUPLICATE KEY UPDATE valeur=VALUES(valeur)", [$b['libelle']]); }
  log_a('annee_creee', $b['libelle']); jout(['id' => $nid], 201);

case 'classes':
  if ($m === 'DELETE') {
    $c = q($pdo, 'SELECT etablissement_id FROM classes WHERE id=?', [$id])->fetchColumn(); if (!$c) jout(['error' => 'not_found'], 404); school_ok($c);
    if ((int)q($pdo, 'SELECT COUNT(*) FROM inscriptions WHERE classe_id=?', [$id])->fetchColumn() > 0) jout(['error' => 'in_use'], 409);
    q($pdo, 'DELETE FROM classes WHERE id=?', [$id]); log_a('classe_supprimee', "classe#$id"); jout(['ok' => true]);
  }
  need($b, ['nom', 'cycle', 'niveau']); $eid = pick_school($b); school_ok($eid);
  if (!in_array($b['cycle'], $cycles) || !q($pdo, 'SELECT 1 FROM etablissements WHERE id=?', [$eid])->fetch()) jout(['error' => 'required'], 422);
  $tc = nul($b['enseignant_id'] ?? null);
  if ($tc && !q($pdo, "SELECT 1 FROM utilisateurs WHERE id=? AND role='enseignant' AND etablissement_id=?", [$tc, $eid])->fetch()) jout(['error' => 'forbidden'], 403);
  if ($m === 'POST') { q($pdo, 'INSERT INTO classes (etablissement_id,cycle,niveau,nom,enseignant_id) VALUES (?,?,?,?,?)', [$eid, $b['cycle'], (int)$b['niveau'], trim($b['nom']), $tc]); log_a('classe_creee', trim($b['nom'])); jout(['id' => $pdo->lastInsertId()], 201); }
  $c = q($pdo, 'SELECT etablissement_id FROM classes WHERE id=?', [$id])->fetchColumn(); school_ok($c);
  q($pdo, 'UPDATE classes SET etablissement_id=?,cycle=?,niveau=?,nom=?,enseignant_id=? WHERE id=?', [$eid, $b['cycle'], (int)$b['niveau'], trim($b['nom']), $tc, $id]);
  log_a('classe_modifiee', "classe#$id"); jout(['ok' => true]);

case 'promote':   // passage au niveau suivant (P5→M1, M4→S1, S3→terminé)
  need($b, ['from', 'to']);
  $w = "i.annee_scolaire=? AND i.statut='en_cours'"; $p = [$b['from']];
  if (!$super) { $w .= ' AND i.etablissement_id=?'; $p[] = $sid; }
  $rows = q($pdo, "SELECT i.id,i.eleve_id,i.etablissement_id,i.cycle,i.niveau FROM inscriptions i WHERE $w", $p)->fetchAll();
  $n = 0; $pdo->beginTransaction();
  foreach ($rows as $x) {
    $nx = next_level($x['cycle'], (int)$x['niveau']);
    q($pdo, "UPDATE inscriptions SET statut='termine' WHERE id=?", [$x['id']]);
    if ($nx && !q($pdo, 'SELECT 1 FROM inscriptions WHERE eleve_id=? AND annee_scolaire=?', [$x['eleve_id'], $b['to']])->fetch()) {
      q($pdo, 'INSERT INTO inscriptions (eleve_id,etablissement_id,classe_id,annee_scolaire,cycle,niveau) VALUES (?,?,NULL,?,?,?)', [$x['eleve_id'], $x['etablissement_id'], $b['to'], $nx[0], $nx[1]]); $n++;
    }
  }
  $pdo->commit(); log_a('promotion', "{$b['from']} → {$b['to']} ($n)"); jout(['promoted' => $n, 'total' => count($rows)]);

// ---------------------------------------------------------------- matières & programmes
case 'subjects':
  if ($m === 'GET') jout(q($pdo, "SELECT s.*,(SELECT COUNT(*) FROM cours c WHERE c.matiere_id=s.id AND c.statut='actif') nb_cours FROM matieres s ORDER BY s.id")->fetchAll());
  only_super(); need($b, ['code', 'nom_en', 'nom_fr', 'nom_ar']);
  try {
    if ($m === 'POST') q($pdo, 'INSERT INTO matieres (code,nom_en,nom_fr,nom_ar,statut) VALUES (?,?,?,?,?)', [trim($b['code']), trim($b['nom_en']), trim($b['nom_fr']), trim($b['nom_ar']), ($b['statut'] ?? '') === 'archive' ? 'archive' : 'actif']);
    else q($pdo, 'UPDATE matieres SET code=?,nom_en=?,nom_fr=?,nom_ar=?,statut=? WHERE id=?', [trim($b['code']), trim($b['nom_en']), trim($b['nom_fr']), trim($b['nom_ar']), ($b['statut'] ?? '') === 'archive' ? 'archive' : 'actif', $id]);
  } catch (PDOException $x) { jout(['error' => 'exists'], 409); }
  log_a('matiere_modifiee', $b['code']); jout(['ok' => true]);

case 'courses':
  if ($m === 'GET') {
    $w = ['1=1']; $p = [];
    eq_f($w, $p, 'matiere_id', $_GET['matiere_id'] ?? ''); eq_f($w, $p, 'cycle', $_GET['cycle'] ?? '');
    jout(q($pdo, 'SELECT * FROM cours WHERE ' . implode(' AND ', $w) . ' ORDER BY niveau, FIELD(type,"lesson","grammar","vocabulary","exercise","resource"), id', $p)->fetchAll());
  }
  only_super();
  if ($m === 'DELETE') { q($pdo, 'DELETE FROM cours WHERE id=?', [$id]); log_a('cours_supprime', "cours#$id"); jout(['ok' => true]); }
  need($b, ['matiere_id', 'cycle', 'niveau', 'type', 'titre']);
  if (!in_array($b['cycle'], $cycles) || !in_array($b['type'], ['lesson', 'grammar', 'vocabulary', 'exercise', 'resource'])) jout(['error' => 'required'], 422);
  $file = null; $fname = null;
  if (!empty($_FILES['fichier']['name']) && $_FILES['fichier']['error'] === UPLOAD_ERR_OK) {
    $ext = strtolower(pathinfo($_FILES['fichier']['name'], PATHINFO_EXTENSION));
    if (!in_array($ext, ['pdf', 'doc', 'docx', 'ppt', 'pptx', 'png', 'jpg', 'jpeg', 'mp3', 'mp4']) || $_FILES['fichier']['size'] > 10 * 1024 * 1024) jout(['error' => 'bad_file'], 422);
    $file = bin2hex(random_bytes(10)) . '.' . $ext; move_uploaded_file($_FILES['fichier']['tmp_name'], __DIR__ . '/uploads/' . $file); $fname = basename($_FILES['fichier']['name']);
  }
  $st = ($b['statut'] ?? '') === 'archive' ? 'archive' : 'actif';
  if ($id) {
    q($pdo, 'UPDATE cours SET matiere_id=?,cycle=?,niveau=?,type=?,titre=?,objectifs=?,statut=? WHERE id=?', [(int)$b['matiere_id'], $b['cycle'], (int)$b['niveau'], $b['type'], trim($b['titre']), nul($b['objectifs'] ?? null), $st, $id]);
    if ($file) q($pdo, 'UPDATE cours SET fichier=?,fichier_nom=? WHERE id=?', [$file, $fname, $id]);
  } else q($pdo, 'INSERT INTO cours (matiere_id,cycle,niveau,type,titre,objectifs,statut,fichier,fichier_nom) VALUES (?,?,?,?,?,?,?,?,?)', [(int)$b['matiere_id'], $b['cycle'], (int)$b['niveau'], $b['type'], trim($b['titre']), nul($b['objectifs'] ?? null), $st, $file, $fname]);
  log_a('cours_modifie', trim($b['titre'])); jout(['ok' => true]);

// ---------------------------------------------------------------- intelligence artificielle (supervision en lecture seule)
case 'ai':
  $SF = $super ? '' : " AND s.eleve_id IN (SELECT eleve_id FROM inscriptions WHERE etablissement_id=$sid)";
  $mo = months(); $since = date('Y-m-01', strtotime('-5 months'));
  jout([
    'analysis' => q($pdo, "SELECT s.type, COUNT(*) n FROM suggestions_ia s WHERE 1=1 $SF GROUP BY s.type")->fetchAll(),
    'validation' => q($pdo, "SELECT s.statut, COUNT(*) n FROM suggestions_ia s WHERE 1=1 $SF GROUP BY s.statut")->fetchAll(),
    'recs' => q($pdo, "SELECT s.id,s.type,s.titre,s.statut,s.cree_le,el.prenom,el.nom FROM suggestions_ia s JOIN eleves el ON el.id=s.eleve_id WHERE 1=1 $SF ORDER BY s.id DESC LIMIT 12")->fetchAll(),
    'perf' => q($pdo, "SELECT COUNT(*) total, COALESCE(SUM(s.erreur_technique),0) errors, ROUND(COALESCE(SUM(s.cout),0),2) cost, ROUND(COALESCE(AVG(s.cout),0),4) avg_cost FROM suggestions_ia s WHERE 1=1 $SF")->fetch(),
    'months' => $mo,
    'cost' => series(q($pdo, "SELECT DATE_FORMAT(s.cree_le,'%Y-%m') ym, ROUND(SUM(s.cout),2) n FROM suggestions_ia s WHERE s.cree_le>=? $SF GROUP BY ym", [$since])->fetchAll(), $mo),
  ]);

// ---------------------------------------------------------------- rapports
case 'reports':
  $type = $_GET['type'] ?? 'performance'; $SF = $super ? '' : " AND s.eleve_id IN (SELECT eleve_id FROM inscriptions WHERE etablissement_id=$sid)";
  $yr = "CASE WHEN MONTH(ev.cree_le)>=9 THEN CONCAT(YEAR(ev.cree_le),'/',YEAR(ev.cree_le)+1) ELSE CONCAT(YEAR(ev.cree_le)-1,'/',YEAR(ev.cree_le)) END";
  $evj = "evaluations ev JOIN utilisateurs u ON u.id=ev.enseignant_id LEFT JOIN etablissements e ON e.id=u.etablissement_id";
  $defs = [
    'performance' => [['school', 'wilaya', 'students', 'avg_score'], "SELECT e.nom AS school, e.wilaya, COUNT(DISTINCT i.eleve_id) students, ROUND(AVG(ev.note),1) avg_score FROM etablissements e LEFT JOIN inscriptions i ON i.etablissement_id=e.id AND i.statut='en_cours' LEFT JOIN evaluations ev ON ev.eleve_id=i.eleve_id WHERE $E GROUP BY e.id ORDER BY e.nom"],
    'progress' => [['year', 'evaluations', 'avg_score'], "SELECT $yr AS year, COUNT(*) evaluations, ROUND(AVG(ev.note),1) avg_score FROM $evj WHERE $E GROUP BY year ORDER BY year"],
    'subjects' => [['subject', 'evaluations', 'avg_score'], "SELECT ev.matiere AS subject, COUNT(*) evaluations, ROUND(AVG(ev.note),1) avg_score FROM $evj WHERE $E GROUP BY ev.matiere ORDER BY avg_score DESC"],
    'schools' => [['school', 'code', 'wilaya', 'cycle', 'status', 'students', 'teachers'], "SELECT e.nom AS school, e.code, e.wilaya, e.cycle, e.statut AS status, (SELECT COUNT(*) FROM inscriptions i WHERE i.etablissement_id=e.id AND i.statut='en_cours') students, (SELECT COUNT(*) FROM utilisateurs x WHERE x.etablissement_id=e.id AND x.role='enseignant' AND x.statut='actif') teachers FROM etablissements e WHERE $E ORDER BY e.nom"],
    'teachers' => [['teacher', 'school', 'classes', 'students', 'evaluations', 'last_login'], "SELECT u.nom AS teacher, e.nom AS school, (SELECT COUNT(*) FROM classes c WHERE c.enseignant_id=u.id) classes, (SELECT COUNT(*) FROM inscriptions i JOIN classes c ON c.id=i.classe_id WHERE c.enseignant_id=u.id AND i.statut='en_cours') students, (SELECT COUNT(*) FROM evaluations ev WHERE ev.enseignant_id=u.id) evaluations, u.derniere_connexion last_login FROM utilisateurs u LEFT JOIN etablissements e ON e.id=u.etablissement_id WHERE u.role='enseignant' AND $E ORDER BY u.nom"],
    'completion' => [['type', 'total', 'accepted', 'modified', 'refused', 'pending', 'completion_rate'], "SELECT s.type, COUNT(*) total, SUM(s.statut='acceptee') accepted, SUM(s.statut='modifiee') modified, SUM(s.statut='refusee') refused, SUM(s.statut='en_attente') pending, ROUND(100*SUM(s.statut IN ('acceptee','modifiee'))/COUNT(*),1) completion_rate FROM suggestions_ia s WHERE 1=1 $SF GROUP BY s.type"],
    'difficulties' => [['type', 'suggestions', 'students_affected'], "SELECT s.type, COUNT(*) suggestions, COUNT(DISTINCT s.eleve_id) students_affected FROM suggestions_ia s WHERE 1=1 $SF GROUP BY s.type ORDER BY suggestions DESC"],
  ];
  if (!isset($defs[$type])) jout(['error' => 'required'], 422);
  [$cols, $sql] = $defs[$type]; $rows = q($pdo, $sql)->fetchAll();
  if (($_GET['format'] ?? '') === 'csv') { log_a('export_rapport', $type); csv_out("report_$type", $cols, $rows); }
  jout(['cols' => $cols, 'rows' => $rows]);

// ---------------------------------------------------------------- notifications
case 'notifications':
  if ($m === 'GET') {
    $w = ['1=1']; $p = []; if (!$super) { $w[] = 'n.etablissement_id=?'; $p[] = $sid; }
    jout(paged($pdo, 'n.*,(SELECT COUNT(*) FROM notification_destinataires d WHERE d.notification_id=n.id) AS destinataires,(SELECT COUNT(*) FROM notification_destinataires d WHERE d.notification_id=n.id AND d.lu_le IS NOT NULL) AS lus', 'notifications n WHERE ' . implode(' AND ', $w), $p, 'n.id DESC'));
  }
  if ($m === 'DELETE') {
    $n = q($pdo, "SELECT etablissement_id FROM notifications WHERE id=? AND statut='planifiee'", [$id])->fetch(); if (!$n) jout(['error' => 'not_found'], 404);
    if (!$super && (int)$n['etablissement_id'] !== $sid) jout(['error' => 'forbidden'], 403);
    q($pdo, 'DELETE FROM notifications WHERE id=?', [$id]); jout(['ok' => true]);
  }
  need($b, ['titre', 'message', 'cible']); $cible = $b['cible']; $cid = nul($b['cible_id'] ?? null);
  if (!in_array($cible, ['tous', 'enseignants', 'eleves', 'ecole', 'classe'])) jout(['error' => 'required'], 422);
  $scope = $super ? null : $sid;
  if ($cible === 'ecole') { if (!$cid) jout(['error' => 'required'], 422); school_ok($cid); }
  if ($cible === 'classe') {
    if (!$cid) jout(['error' => 'required'], 422);
    $c = q($pdo, 'SELECT etablissement_id FROM classes WHERE id=?', [$cid])->fetchColumn(); if (!$c) jout(['error' => 'not_found'], 404); school_ok($c);
  }
  $when = nul($b['planifiee_le'] ?? null); $plan = $when && strtotime($when) > time();
  q($pdo, 'INSERT INTO notifications (titre,message,cible,cible_id,etablissement_id,statut,planifiee_le,cree_par) VALUES (?,?,?,?,?,?,?,?)',
    [trim($b['titre']), trim($b['message']), $cible, in_array($cible, ['ecole', 'classe']) ? $cid : null, $scope, $plan ? 'planifiee' : 'envoyee', $plan ? date('Y-m-d H:i:s', strtotime($when)) : null, $u['id']]);
  $nid = (int)$pdo->lastInsertId(); if (!$plan) deliver($pdo, $nid);
  log_a($plan ? 'notification_planifiee' : 'notification_envoyee', trim($b['titre'])); jout(['id' => $nid], 201);

// ---------------------------------------------------------------- paramètres & sécurité
case 'settings':
  if ($m === 'GET') { $o = []; foreach ($pdo->query('SELECT cle,valeur FROM parametres') as $x) $o[$x['cle']] = $x['valeur']; jout($o); }
  only_super();
  foreach (['platform_name', 'languages', 'default_lang', 'session_minutes', 'password_min', 'max_attempts'] as $k)
    if (isset($b[$k]) && trim((string)$b[$k]) !== '') q($pdo, 'INSERT INTO parametres VALUES (?,?) ON DUPLICATE KEY UPDATE valeur=VALUES(valeur)', [$k, trim((string)$b[$k])]);
  log_a('parametres_modifies'); jout(['ok' => true]);

case 'password':
  need($b, ['old', 'new']); $cur = q($pdo, 'SELECT mot_de_passe FROM utilisateurs WHERE id=?', [$u['id']])->fetchColumn();
  if (!password_verify($b['old'], $cur)) jout(['error' => 'invalid_login'], 401);
  if (strlen($b['new']) < (int)param('password_min', 6)) jout(['error' => 'pwd_short'], 422);
  q($pdo, 'UPDATE utilisateurs SET mot_de_passe=? WHERE id=?', [password_hash($b['new'], PASSWORD_DEFAULT), $u['id']]); log_a('mot_de_passe_change'); jout(['ok' => true]);

case 'backup':   // sauvegarde JSON des tables principales (sans mots de passe ni jetons)
  only_super(); $o = [];
  foreach (['etablissements' => '*', 'utilisateurs' => 'id,etablissement_id,nom,email,role,statut,derniere_connexion,specialite,cree_le', 'classes' => '*', 'eleves' => '*', 'inscriptions' => '*', 'evaluations' => '*', 'matieres' => '*', 'cours' => '*', 'niveaux' => '*', 'annees_scolaires' => '*', 'transferts' => '*'] as $tb => $cols)
    $o[$tb] = $pdo->query("SELECT $cols FROM $tb")->fetchAll();
  log_a('sauvegarde_telechargee'); header('Content-Type: application/json'); header('Content-Disposition: attachment; filename="lumetra_backup_' . date('Ymd_His') . '.json"');
  echo json_encode($o, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT); exit;

// ---------------------------------------------------------------- journal d'audit
case 'cards':   // cartes d'étudiant : le super admin voit tout, l'admin d'école uniquement son établissement
  $w = ["el.statut<>'interrompu'"]; $p = [];
  if (!$super) { $w[] = 'e.id=?'; $p[] = $sid; }
  foreach (['eleve' => 'el.id', 'classe' => 'i.classe_id', 'etab' => 'e.id', 'wilaya' => 'e.wilaya', 'cycle' => 'i.cycle', 'niveau' => 'i.niveau'] as $k => $col) eq_f($w, $p, $col, $_GET[$k] ?? '');
  $from = 'eleves el JOIN inscriptions i ON i.eleve_id=el.id AND i.id=(SELECT MAX(id) FROM inscriptions WHERE eleve_id=el.id) JOIN etablissements e ON e.id=i.etablissement_id';
  if ($m === 'POST' && $id) {
    if (!q($pdo, "SELECT 1 FROM $from WHERE el.id=?" . ($super ? '' : " AND e.id=$sid"), [$id])->fetch()) jout(['error' => 'forbidden'], 403);
    if ($a === 'regen') { qr_token($pdo, $id, true); log_a('qr_regenere', "eleve#$id"); jout(['ok' => true]); }
    if ($a === 'photo') { $f = photo_upload($pdo, $id); if (!$f) jout(['error' => 'required'], 422); log_a('photo_eleve', "eleve#$id"); jout(['photo' => $f]); }
  }
  $ids = q($pdo, "SELECT el.id FROM $from WHERE " . implode(' AND ', $w) . ' ORDER BY el.nom,el.prenom LIMIT 300', $p)->fetchAll(PDO::FETCH_COLUMN);
  log_a('cartes_consultees', count($ids) . ' cartes'); jout(card_data($pdo, $ids));

case 'audit':
  $w = [$E]; $p = [];
  like_f($w, $p, ['a.action', 'a.objet'], trim($_GET['q'] ?? '')); eq_f($w, $p, 'a.resultat', $_GET['resultat'] ?? '');
  $from = 'audit_log a LEFT JOIN utilisateurs u ON u.id=a.utilisateur_id LEFT JOIN etablissements e ON e.id=u.etablissement_id WHERE ' . implode(' AND ', $w);
  if (($_GET['format'] ?? '') === 'csv') { only_super(); csv_out('audit_log', ['id', 'cree_le', 'user_nom', 'action', 'objet', 'resultat', 'ip'], q($pdo, "SELECT a.id,a.cree_le,u.nom AS user_nom,a.action,a.objet,a.resultat,a.ip FROM $from ORDER BY a.id DESC LIMIT 5000", $p)->fetchAll()); }
  jout(paged($pdo, 'a.id,a.action,a.objet,a.resultat,a.ip,a.cree_le,u.nom AS user_nom', $from, $p, 'a.id DESC'));
}
jout(['error' => 'not_found'], 404);
