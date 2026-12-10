<?php
// Diagnostic d'installation Lumetra — ouvrir http://localhost/lumetra/web/check.php puis SUPPRIMER ce fichier.
header('Content-Type: text/html; charset=utf-8');
$rows = []; $ok = fn($t, $v, $hint = '') => $rows[] = [$t, $v, $hint];
$ok('PHP ≥ 8.0', PHP_VERSION_ID >= 80000, 'Version actuelle : ' . PHP_VERSION . ' (le code utilise str_contains / fn). Mettez à jour XAMPP si besoin.');
$ok('Extension pdo_mysql', extension_loaded('pdo_mysql'), 'Activez extension=pdo_mysql dans php.ini');
$ok('Extension mbstring', extension_loaded('mbstring'), 'Activez extension=mbstring dans php.ini');
$ok('Dossier uploads (écriture)', is_writable(__DIR__ . '/uploads'), 'Donnez les droits d\'écriture à web/uploads');
$ok('Dossier uploads/portfolio', is_dir(__DIR__ . '/uploads/portfolio') && is_writable(__DIR__ . '/uploads/portfolio'), 'Créez web/uploads/portfolio');
$ok('Dossier uploads/avatars', is_dir(__DIR__ . '/uploads/avatars') && is_writable(__DIR__ . '/uploads/avatars'), 'Créez web/uploads/avatars');
$pdo = null;
try { require 'inc.php'; $ok('Connexion MySQL', true); }
catch (Throwable $e) { $ok('Connexion MySQL', false, 'Vérifiez DB_HOST / DB_NAME / DB_USER / DB_PASS en haut de web/inc.php — ' . $e->getMessage()); }
if ($pdo) {
  $need = ['etablissements' => ['code', 'commune', 'cycle'], 'utilisateurs' => ['eleve_id', 'avatar', 'specialite'], 'eleves' => ['sexe', 'qr_token', 'photo'], 'evaluations' => ['matiere_id'], 'suggestions_ia' => ['revu_le'], 'exercice_eleves' => ['reponses_texte'], 'notes_eleves' => ['partage'],
    'classes' => [], 'inscriptions' => [], 'transferts' => [], 'audit_log' => ['ip'], 'matieres' => [], 'cours' => [], 'niveaux' => [], 'annees_scolaires' => [], 'notifications' => [], 'notification_destinataires' => [], 'parametres' => [],
    'exercices' => [], 'exercice_questions' => [], 'ia_classements' => [], 'rapports_eleves' => [], 'enseignant_prefs' => [], 'portfolio' => [], 'eleve_badges' => [], 'eleve_prefs' => []];
  foreach ($need as $t => $cols) {
    try { $c = $pdo->query("SHOW COLUMNS FROM `$t`")->fetchAll(PDO::FETCH_COLUMN); $miss = array_diff($cols, $c); $ok("Table $t", !$miss, $miss ? 'Colonnes manquantes : ' . implode(', ', $miss) . ' — importez les migrations dans l\'ordre' : ''); }
    catch (Throwable $e) { $ok("Table $t", false, 'Table absente — importez database/lumetra_complet.sql'); }
  }
  foreach (['superadmin@lumetra.dz' => 'super_admin', 'benali@lumetra.dz' => 'enseignant', 'ines.guendouz@eleve.lumetra.dz' => 'eleve'] as $m => $role) {
    try { $ok("Compte de démonstration $m", (bool)$pdo->query("SELECT 1 FROM utilisateurs WHERE email=" . $pdo->quote($m) . " AND role='$role'")->fetch(), 'Les données de démonstration ne sont pas importées'); } catch (Throwable $e) { $ok("Compte $m", false, $e->getMessage()); }
  }
}
$bad = count(array_filter($rows, fn($r) => !$r[1]));
?><!doctype html><meta charset="utf-8"><title>Lumetra – diagnostic</title>
<body style="font-family:Segoe UI,Arial;max-width:760px;margin:30px auto;padding:0 16px">
<h2 style="color:#8B1A2F">Lumetra – diagnostic d'installation</h2>
<p><b><?= $bad ? "$bad point(s) à corriger" : 'Tout est prêt ✔' ?></b><?= $bad ? '' : ' — <a href="login.php">ouvrir Lumetra</a>. Supprimez ensuite ce fichier (check.php).' ?></p>
<table cellpadding="7" style="border-collapse:collapse;width:100%"><?php foreach ($rows as $r): ?>
<tr style="border-bottom:1px solid #eee"><td><?= $r[1] ? '✅' : '❌' ?></td><td><?= htmlspecialchars($r[0]) ?></td><td style="color:#7a6a6e;font-size:13px"><?= $r[1] ? '' : htmlspecialchars($r[2]) ?></td></tr><?php endforeach; ?></table></body>
