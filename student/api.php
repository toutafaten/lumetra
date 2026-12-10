<?php
// API JSON de l'espace élève : un élève ne voit QUE son propre dossier et ne peut pas modifier ses résultats officiels.
require '../inc.php';
$u = must_login(); csrf_check();
if (($u['role'] ?? '') !== 'eleve') jout(['error' => 'forbidden'], 403);
$uid = (int)$u['id'];
$row = q($pdo, 'SELECT statut,eleve_id FROM utilisateurs WHERE id=?', [$uid])->fetch();
if (!$row || $row['statut'] !== 'actif' || !$row['eleve_id']) { session_destroy(); jout(['error' => 'unauthenticated'], 401); }
$eid = (int)$row['eleve_id'];
if (!q($pdo, "SELECT 1 FROM audit_log WHERE utilisateur_id=? AND action='student_activity' AND DATE(cree_le)=CURDATE() LIMIT 1", [$uid])->fetch()) log_a('student_activity');   // sert à la série d'apprentissage
$r = $_GET['r'] ?? ''; $m = $_SERVER['REQUEST_METHOD']; $id = (int)($_GET['id'] ?? 0); $a = $_GET['a'] ?? ''; $b = inp();
const SUBJ = "COALESCE(ev.matiere_id, CASE ev.matiere WHEN 'math' THEN (SELECT id FROM matieres WHERE code='math') WHEN 'science' THEN (SELECT id FROM matieres WHERE code='science') ELSE (SELECT MIN(em.matiere_id) FROM enseignant_matieres em WHERE em.enseignant_id=ev.enseignant_id) END, 1)";
const XSUBJ = "(SELECT MIN(em.matiere_id) FROM enseignant_matieres em WHERE em.enseignant_id=x.enseignant_id)";
const QUOTES = 3;

function mean(array $x) { return $x ? array_sum($x) / count($x) : null; }
function rnd($v, int $d = 1) { return $v === null ? null : round($v, $d); }
function year_label(string $d): string { $t = strtotime($d); $y = (int)date('Y', $t); return (int)date('n', $t) >= 9 ? "$y/" . ($y + 1) : ($y - 1) . "/$y"; }
function evals(PDO $pdo, int $eid): array {
  return q($pdo, 'SELECT ev.id,ev.matiere AS skill,ev.note,ev.commentaire,ev.cree_le,' . SUBJ . ' AS sid,u.nom AS teacher,ev.enseignant_id FROM evaluations ev JOIN utilisateurs u ON u.id=ev.enseignant_id WHERE ev.eleve_id=? ORDER BY ev.cree_le,ev.id', [$eid])->fetchAll();
}
function by_skill(array $evs): array { $o = []; foreach ($evs as $e) $o[$e['skill']][] = (float)$e['note']; return array_map(fn($l) => rnd(mean($l)), $o); }
function notes(array $evs): array { return array_map(fn($e) => (float)$e['note'], $evs); }
function half_delta(array $evs): float { $n = notes($evs); $c = count($n); if ($c < 4) return 0; $h = intdiv($c, 2); return round(mean(array_slice($n, $h)) - mean(array_slice($n, 0, $h)), 1); }
function thirds(array $evs): array {   // début vs actuel, par compétence
  $by = []; foreach ($evs as $e) $by[$e['skill']][] = (float)$e['note']; $o = [];
  foreach ($by as $k => $l) { $n = count($l); $t = max(1, intdiv($n, 3)); $s = $n >= 2 ? rnd(mean(array_slice($l, 0, $t))) : null; $c = rnd(mean($n >= 2 ? array_slice($l, -$t) : $l)); $o[$k] = ['avg' => rnd(mean($l)), 'start' => $s, 'current' => $c, 'delta' => $s === null ? null : rnd($c - $s), 'n' => $n]; }
  return $o;
}
function streak(array $dates): int { $set = array_flip($dates); $d = strtotime(date('Y-m-d')); if (!isset($set[date('Y-m-d', $d)])) $d = strtotime('-1 day', $d); $n = 0; while (isset($set[date('Y-m-d', $d)])) { $n++; $d = strtotime('-1 day', $d); } return $n; }
function profile_row(PDO $pdo, int $eid): array {
  return q($pdo, "SELECT el.id,el.code_lumetra,el.nom,el.prenom,el.date_naissance,el.sexe,i.annee_scolaire,i.cycle,i.niveau,e.nom AS ecole,e.wilaya,c.nom AS classe,t.nom AS enseignant
    FROM eleves el LEFT JOIN inscriptions i ON i.eleve_id=el.id AND i.id=(SELECT MAX(id) FROM inscriptions WHERE eleve_id=el.id) LEFT JOIN etablissements e ON e.id=i.etablissement_id
    LEFT JOIN classes c ON c.id=i.classe_id LEFT JOIN utilisateurs t ON t.id=c.enseignant_id WHERE el.id=?", [$eid])->fetch();
}
function inscriptions(PDO $pdo, int $eid): array { return q($pdo, 'SELECT i.annee_scolaire,i.cycle,i.niveau,i.statut,e.nom AS ecole,e.wilaya FROM inscriptions i JOIN etablissements e ON e.id=i.etablissement_id WHERE i.eleve_id=? ORDER BY i.id', [$eid])->fetchAll(); }
function prefs(PDO $pdo, int $uid): array { q($pdo, 'INSERT IGNORE INTO eleve_prefs (utilisateur_id) VALUES (?)', [$uid]); return q($pdo, 'SELECT * FROM eleve_prefs WHERE utilisateur_id=?', [$uid])->fetch(); }
function save_upload(string $key, string $dir, array $ok, int $max): ?array {
  if (empty($_FILES[$key]['name']) || $_FILES[$key]['error'] !== UPLOAD_ERR_OK) return null;
  $ext = strtolower(pathinfo($_FILES[$key]['name'], PATHINFO_EXTENSION));
  if (!in_array($ext, $ok) || $_FILES[$key]['size'] > $max) jout(['error' => 'bad_file'], 422);
  $f = bin2hex(random_bytes(10)) . '.' . $ext; if (!is_dir(__DIR__ . "/../uploads/$dir")) mkdir(__DIR__ . "/../uploads/$dir", 0755, true);
  move_uploaded_file($_FILES[$key]['tmp_name'], __DIR__ . "/../uploads/$dir/$f"); return [$f, mb_substr(basename($_FILES[$key]['name']), 0, 150)];
}
function badge_codes(array $c): array {
  $d = ['first_steps' => $c['n'] >= 1, 'star_90' => $c['max'] >= 90, 'perfect' => $c['max'] >= 100, 'steady_10' => $c['n'] >= 10, 'steady_25' => $c['n'] >= 25, 'rising' => $c['delta'] >= 5, 'allround' => $c['subs'] >= 3 && $c['min_sub'] >= 60,
    'top_avg' => $c['avg'] >= 85, 'ex_1' => $c['ex'] >= 1, 'ex_5' => $c['ex'] >= 5, 'streak_3' => $c['streak'] >= 3, 'streak_7' => $c['streak'] >= 7, 'streak_14' => $c['streak'] >= 14, 'portfolio' => $c['port'] >= 1, 'best_subject' => $c['best'] >= 90];
  return $d;
}
$subjects = q($pdo, 'SELECT id,code,nom_en,nom_fr,nom_ar FROM matieres WHERE statut=\'actif\' ORDER BY id')->fetchAll();
$cur = param('current_year', '2026/2027');

switch ($r) {

case 'lookups':
  $p = profile_row($pdo, $eid); $av = q($pdo, 'SELECT avatar FROM utilisateurs WHERE id=?', [$uid])->fetchColumn();
  jout(['profile' => $p, 'avatar' => $av, 'subjects' => $subjects, 'current_year' => $cur, 'prefs' => prefs($pdo, $uid)]);

case 'dashboard':
  $ev = evals($pdo, $eid); $ce = array_values(array_filter($ev, fn($e) => year_label($e['cree_le']) === $cur)); $base = $ce ?: $ev;
  $dates = array_merge(array_column(q($pdo, "SELECT DISTINCT DATE(cree_le) d FROM audit_log WHERE utilisateur_id=? AND action='student_activity'", [$uid])->fetchAll(), 'd'), array_map(fn($e) => substr($e['cree_le'], 0, 10), $ev),
    array_map(fn($x) => substr($x, 0, 10), q($pdo, 'SELECT rendu_le FROM exercice_eleves WHERE eleve_id=? AND rendu_le IS NOT NULL', [$eid])->fetchAll(PDO::FETCH_COLUMN)));
  $st = streak(array_unique($dates)); $sub = [];
  foreach ($subjects as $s) { $l = array_filter($base, fn($e) => $e['sid'] == $s['id']); if ($l) $sub[] = $s + ['avg' => rnd(mean(notes($l))), 'n' => count($l)]; }
  usort($sub, fn($x, $y) => $y['avg'] <=> $x['avg']); $avg = rnd(mean(notes($base)));
  $mo = []; foreach ($ev as $e) $mo[substr($e['cree_le'], 0, 7)][] = (float)$e['note']; ksort($mo); $mo = array_slice($mo, -6, 6, true);
  $ex = (int)q($pdo, "SELECT COUNT(*) FROM exercice_eleves WHERE eleve_id=? AND statut IN ('rendu','corrige')", [$eid])->fetchColumn(); $port = (int)q($pdo, 'SELECT COUNT(*) FROM portfolio WHERE eleve_id=?', [$eid])->fetchColumn();
  $earned = array_keys(array_filter(badge_codes(['n' => count($ev), 'max' => $ev ? max(notes($ev)) : 0, 'delta' => half_delta($base), 'subs' => count($sub), 'min_sub' => $sub ? min(array_column($sub, 'avg')) : 0, 'avg' => $avg ?? 0, 'ex' => $ex, 'streak' => $st, 'port' => $port, 'best' => $sub[0]['avg'] ?? 0])));
  foreach ($earned as $c) q($pdo, 'INSERT IGNORE INTO eleve_badges (eleve_id,code) VALUES (?,?)', [$eid, $c]);
  $bd = q($pdo, 'SELECT code,obtenu_le FROM eleve_badges WHERE eleve_id=? ORDER BY obtenu_le DESC', [$eid])->fetchAll();
  $weak = null; $g = []; foreach ($base as $e) $g[$e['sid'] . '|' . $e['skill']][] = (float)$e['note'];
  foreach ($g as $k => $l) if (count($l) >= 2 && ($weak === null || mean($l) < $weak['avg'])) { [$sid, $sk] = explode('|', $k); $weak = ['sid' => (int)$sid, 'skill' => $sk, 'avg' => rnd(mean($l))]; }
  $recent = array_merge(
    array_map(fn($e) => ['k' => 'result', 'a' => $e['skill'], 'b' => $e['note'], 'dt' => $e['cree_le']], array_slice(array_reverse($ev), 0, 3)),
    q($pdo, "SELECT 'exercise' k, x.titre a, ee.statut b, ee.rendu_le dt FROM exercice_eleves ee JOIN exercices x ON x.id=ee.exercice_id WHERE ee.eleve_id=? AND ee.rendu_le IS NOT NULL ORDER BY ee.rendu_le DESC LIMIT 3", [$eid])->fetchAll(),
    array_map(fn($x) => ['k' => 'badge', 'a' => $x['code'], 'b' => '', 'dt' => $x['obtenu_le']], array_slice($bd, 0, 2)));
  usort($recent, fn($x, $y) => strcmp($y['dt'], $x['dt']));
  jout(['profile' => profile_row($pdo, $eid), 'avg' => $avg, 'delta' => half_delta($base), 'spark' => array_map(fn($l) => rnd(mean($l)), array_values($mo)), 'spark_labels' => array_keys($mo), 'badges' => $bd, 'badge_total' => count($earned), 'streak' => $st, 'subjects' => $sub,
    'journey' => inscriptions($pdo, $eid), 'recent' => array_slice($recent, 0, 5), 'reco' => $weak, 'pending' => (int)q($pdo, "SELECT COUNT(*) FROM exercice_eleves ee JOIN exercices x ON x.id=ee.exercice_id WHERE ee.eleve_id=? AND ee.statut='assigne' AND x.statut='publie'", [$eid])->fetchColumn(), 'quote' => (int)date('z') % QUOTES]);

case 'profile':
  $av = q($pdo, 'SELECT avatar,email FROM utilisateurs WHERE id=?', [$uid])->fetch();
  jout(['profile' => profile_row($pdo, $eid), 'avatar' => $av['avatar'], 'email' => $av['email'], 'path' => inscriptions($pdo, $eid)]);

case 'journey':
  $ins = inscriptions($pdo, $eid); $ev = evals($pdo, $eid); $ys = []; foreach ($ev as $e) $ys[year_label($e['cree_le'])][] = $e;
  $cyc = ['primaire' => 5, 'moyen' => 4, 'secondaire' => 3]; $out = [];
  foreach ($cyc as $c => $n) { $yrs = []; for ($k = 1; $k <= $n; $k++) { $i = null; foreach ($ins as $x) if ($x['cycle'] === $c && (int)$x['niveau'] === $k) $i = $x;
      $yrs[] = ['niveau' => $k, 'annee' => $i['annee_scolaire'] ?? null, 'ecole' => $i['ecole'] ?? null, 'status' => !$i ? 'locked' : ($i['statut'] === 'en_cours' ? 'current' : 'done'), 'avg' => $i ? rnd(mean(notes($ys[$i['annee_scolaire']] ?? []))) : null]; }
    $out[] = ['cycle' => $c, 'years' => $yrs]; }
  if (($_GET['cycle'] ?? '') && ($_GET['niveau'] ?? '')) {
    $i = null; foreach ($ins as $x) if ($x['cycle'] === $_GET['cycle'] && (int)$x['niveau'] === (int)$_GET['niveau']) $i = $x; if (!$i) jout(['error' => 'not_found'], 404);
    $l = $ys[$i['annee_scolaire']] ?? []; $subs = [];
    foreach ($subjects as $s) { $x = array_values(array_filter($l, fn($e) => $e['sid'] == $s['id'])); if ($x) $subs[] = $s + ['avg' => rnd(mean(notes($x))), 'skills' => by_skill($x)]; }
    jout(['year' => $i, 'avg' => rnd(mean(notes($l))), 'subjects' => $subs, 'comments' => array_values(array_map(fn($e) => ['skill' => $e['skill'], 'text' => $e['commentaire'], 'teacher' => $e['teacher'], 'dt' => $e['cree_le']], array_filter($l, fn($e) => $e['commentaire'] && !str_starts_with($e['commentaire'], 'Exercise:'))))]);
  }
  jout(['cycles' => $out]);

case 'subjects':
  $ev = evals($pdo, $eid); $p = profile_row($pdo, $eid);
  if (!$id) { $o = []; foreach ($subjects as $s) { $l = array_filter($ev, fn($e) => $e['sid'] == $s['id']); $c = array_filter($l, fn($e) => year_label($e['cree_le']) === $cur); if ($l) $o[] = $s + ['avg' => rnd(mean(notes($c ?: $l))), 'n' => count($l)]; } jout($o); }
  $s = null; foreach ($subjects as $x) if ($x['id'] == $id) $s = $x; if (!$s) jout(['error' => 'not_found'], 404);
  $l = array_values(array_filter($ev, fn($e) => $e['sid'] == $id)); $ins = inscriptions($pdo, $eid); $Y = [];
  foreach ($l as $e) $Y[year_label($e['cree_le'])][] = $e; ksort($Y); $hist = [];
  foreach ($Y as $y => $list) { $lv = null; foreach ($ins as $i) if ($i['annee_scolaire'] === $y) $lv = $i; $hist[] = ['annee' => $y, 'cycle' => $lv['cycle'] ?? null, 'niveau' => $lv['niveau'] ?? null, 'avg' => rnd(mean(notes($list))), 'skills' => by_skill($list), 'n' => count($list)]; }
  $last = $hist ? end($hist)['annee'] : $cur; $cy = $Y[$cur] ?? ($Y[$last] ?? []); $sk = thirds($cy); $prev = null; $keys = array_keys($Y); $pos = array_search($last, $keys);
  if ($pos > 0) $prev = by_skill($Y[$keys[$pos - 1]]);
  foreach ($sk as $k => &$v) $v['prev'] = $prev[$k] ?? null; unset($v);
  $fb = array_values(array_map(fn($e) => ['text' => $e['commentaire'], 'teacher' => $e['teacher'], 'dt' => $e['cree_le'], 'skill' => $e['skill']], array_reverse(array_filter($l, fn($e) => $e['commentaire'] && !str_starts_with($e['commentaire'], 'Exercise:')))));
  $nt = q($pdo, 'SELECT n.texte AS text,u.nom AS teacher,n.cree_le AS dt FROM notes_eleves n JOIN utilisateurs u ON u.id=n.enseignant_id WHERE n.eleve_id=? AND n.partage=1 AND EXISTS (SELECT 1 FROM enseignant_matieres em WHERE em.enseignant_id=n.enseignant_id AND em.matiere_id=?) ORDER BY n.id DESC', [$eid, $id])->fetchAll();
  $lessons = ($p['cycle'] ?? null) ? q($pdo, "SELECT id,type,titre,objectifs,fichier,fichier_nom FROM cours WHERE matiere_id=? AND cycle=? AND niveau=? AND statut='actif' ORDER BY id", [$id, $p['cycle'], $p['niveau']])->fetchAll() : [];
  jout(['subject' => $s, 'history' => $hist, 'results' => array_values(array_map(fn($e) => ['id' => $e['id'], 'skill' => $e['skill'], 'note' => $e['note'], 'dt' => $e['cree_le'], 'teacher' => $e['teacher'], 'comment' => $e['commentaire'] && !str_starts_with($e['commentaire'], 'Exercise:') ? $e['commentaire'] : null, 'annee' => year_label($e['cree_le'])], array_reverse($l))),
    'skills' => $sk, 'strong' => array_keys(array_filter($sk, fn($v) => $v['avg'] >= 75)), 'weak' => array_keys(array_filter($sk, fn($v) => $v['avg'] < 60)), 'improving' => array_keys(array_filter($sk, fn($v) => $v['delta'] !== null && $v['delta'] >= 5)),
    'feedback' => array_merge($nt, $fb), 'lessons' => $lessons, 'year' => $last]);

case 'exercises':
  if ($m === 'GET' && !$id) {
    $ev = evals($pdo, $eid); $ce = array_filter($ev, fn($e) => year_label($e['cree_le']) === $cur); $g = []; foreach ($ce ?: $ev as $e) $g[$e['skill']][] = (float)$e['note']; $weak = array_keys(array_filter($g, fn($l) => mean($l) < 65));
    $l = q($pdo, "SELECT x.id,x.titre,x.competence,x.type,x.difficulte,x.date_limite,x.remedial,x.cycle,x.niveau,ee.statut,ee.note,ee.rendu_le,ee.temps_sec," . XSUBJ . " AS sid FROM exercice_eleves ee JOIN exercices x ON x.id=ee.exercice_id WHERE ee.eleve_id=? AND x.statut='publie' ORDER BY FIELD(ee.statut,'assigne','rendu','corrige'), x.date_limite", [$eid])->fetchAll();
    jout(array_map(function ($x) use ($weak) { $x['recommended'] = $x['statut'] === 'assigne' && in_array($x['competence'], $weak) ? 1 : 0; return $x; }, $l));
  }
  $x = q($pdo, "SELECT x.*,ee.statut AS st,ee.note,ee.temps_sec,ee.reponses,ee.commentaire AS fb," . XSUBJ . " AS sid FROM exercice_eleves ee JOIN exercices x ON x.id=ee.exercice_id WHERE ee.eleve_id=? AND x.id=? AND x.statut='publie'", [$eid, $id])->fetch(); if (!$x) jout(['error' => 'not_found'], 404);
  $qs = q($pdo, 'SELECT id,ordre,enonce,choix,reponse,points FROM exercice_questions WHERE exercice_id=? ORDER BY ordre', [$id])->fetchAll();
  $auto = in_array($x['type'], ['mcq', 'tf']) && $qs && !array_filter($qs, fn($q) => trim((string)$q['reponse']) === '');
  if ($m === 'GET') {
    $ok = json_decode((string)$x['reponses'], true) ?: [];
    foreach ($qs as &$qq) { $ch = $qq['choix'] ? json_decode($qq['choix'], true) : []; if ($x['type'] !== 'tf' && $ch) { mt_srand(crc32($qq['id'] . '-' . $eid)); shuffle($ch); } $qq['choix'] = $ch;
      $qq['ok'] = $x['st'] === 'corrige' && isset($ok[$qq['id']]) ? (int)$ok[$qq['id']] : null; if ($x['st'] !== 'corrige') unset($qq['reponse']); } unset($qq);
    jout(['exercise' => ['id' => $x['id'], 'titre' => $x['titre'], 'consignes' => $x['consignes'], 'type' => $x['type'], 'competence' => $x['competence'], 'difficulte' => $x['difficulte'], 'date_limite' => $x['date_limite'], 'remedial' => $x['remedial'], 'statut' => $x['st'], 'note' => $x['note'], 'feedback' => $x['fb'], 'sid' => $x['sid'], 'auto' => $auto], 'questions' => $qs]);
  }
  if ($m === 'POST' && $a === 'submit') {
    if ($x['st'] !== 'assigne') jout(['error' => 'in_use'], 409);
    $ans = (array)($b['answers'] ?? []); $time = max(1, min(14400, (int)($b['temps'] ?? 60))); $ok = []; $tot = 0; $got = 0;
    foreach ($qs as $qq) { $tot += (int)$qq['points']; $good = trim((string)$qq['reponse']) !== '' && mb_strtolower(trim((string)($ans[$qq['id']] ?? ''))) === mb_strtolower(trim($qq['reponse'])); $ok[$qq['id']] = $good ? 1 : 0; if ($good) $got += (int)$qq['points']; }
    $texts = json_encode(array_map(fn($v) => mb_substr((string)$v, 0, 2000), $ans), JSON_UNESCAPED_UNICODE);
    if ($auto) {
      $note = $tot ? (int)round(100 * $got / $tot) : 0;
      q($pdo, "UPDATE exercice_eleves SET statut='corrige', note=?, temps_sec=?, rendu_le=NOW(), commentaire='Auto-graded', reponses=?, reponses_texte=? WHERE exercice_id=? AND eleve_id=?", [$note, $time, json_encode($ok), $texts, $id, $eid]);
      q($pdo, 'INSERT INTO evaluations (eleve_id,enseignant_id,matiere,note,commentaire,matiere_id) VALUES (?,?,?,?,?,?)', [$eid, $x['enseignant_id'], $x['competence'], $note, 'Exercise: ' . $x['titre'], $x['sid']]);
      log_a('exercice_termine', "ex#$id note=$note"); jout(['status' => 'corrige', 'note' => $note]);
    }
    q($pdo, "UPDATE exercice_eleves SET statut='rendu', temps_sec=?, rendu_le=NOW(), reponses_texte=? WHERE exercice_id=? AND eleve_id=?", [$time, $texts, $id, $eid]);
    log_a('exercice_rendu', "ex#$id"); jout(['status' => 'rendu', 'note' => null]);
  }
  break;

case 'progress':
  $ev = evals($pdo, $eid); $ins = inscriptions($pdo, $eid); $Y = []; foreach ($ev as $e) $Y[year_label($e['cree_le'])][] = $e; ksort($Y);
  $sel = array_values(array_filter(array_map('intval', explode(',', $_GET['subjects'] ?? '')))); $sel = $sel ?: array_slice(array_column(array_filter($subjects, fn($s) => array_filter($ev, fn($e) => $e['sid'] == $s['id'])), 'id'), 0, 2);
  $y1 = $_GET['y1'] ?? (array_keys($Y)[0] ?? $cur); $y2 = $_GET['y2'] ?? ($Y ? array_key_last($Y) : $cur);
  $years = []; foreach ($Y as $y => $l) { $lv = null; foreach ($ins as $i) if ($i['annee_scolaire'] === $y) $lv = $i; $years[] = ['annee' => $y, 'avg' => rnd(mean(notes($l))), 'cycle' => $lv['cycle'] ?? null, 'niveau' => $lv['niveau'] ?? null, 'subjects' => array_map(fn($s) => (function ($x) { return $x ? rnd(mean(notes($x))) : null; })(array_filter($l, fn($e) => $e['sid'] == $s['id'])), array_column($subjects, null, 'id'))]; }
  $months = array_values(array_unique(array_map(fn($e) => substr($e['cree_le'], 0, 7), $ev))); sort($months); $series = [];
  foreach ($sel as $sid) { $mm = []; foreach ($ev as $e) if ($e['sid'] == $sid) $mm[substr($e['cree_le'], 0, 7)][] = (float)$e['note']; $series[] = ['sid' => $sid, 'data' => array_map(fn($k) => isset($mm[$k]) ? rnd(mean($mm[$k])) : null, $months)]; }
  $cmp = []; $A = thirds(array_filter($Y[$y1] ?? [], fn($e) => !$sel || in_array($e['sid'], $sel) || true)); $Bk = by_skill($Y[$y2] ?? []); $Ak = by_skill($Y[$y1] ?? []);
  foreach (array_unique(array_merge(array_keys($Ak), array_keys($Bk))) as $k) $cmp[] = ['skill' => $k, 'a' => $Ak[$k] ?? null, 'b' => $Bk[$k] ?? null, 'delta' => isset($Ak[$k], $Bk[$k]) ? rnd($Bk[$k] - $Ak[$k]) : null];
  $cur_sk = thirds($Y[$cur] ?? $ev);
  jout(['years' => $years, 'months' => $months, 'series' => $series, 'selected' => $sel, 'y1' => $y1, 'y2' => $y2, 'compare' => $cmp,
    'improved' => array_keys(array_filter($cur_sk, fn($v) => $v['delta'] !== null && $v['delta'] >= 5)), 'to_work' => array_keys(array_filter($cur_sk, fn($v) => $v['current'] < 65)), 'overall' => array_map(fn($y) => ['annee' => $y['annee'], 'avg' => $y['avg']], $years)]);

case 'card':
  if ($m === 'POST' && $a === 'regen') { qr_token($pdo, $eid, true); log_a('qr_regenere', "eleve#$eid"); jout(['ok' => true]); }
  jout(card_data($pdo, [$eid])[0] ?? []);

case 'portfolio':
  if ($m === 'GET') { $w = ['eleve_id=?']; $p = [$eid]; foreach (['annee_scolaire' => 'annee', 'type' => 'type', 'matiere_id' => 'subject'] as $col => $k) if (($_GET[$k] ?? '') !== '') { $w[] = "$col=?"; $p[] = $_GET[$k]; } jout(q($pdo, 'SELECT * FROM portfolio WHERE ' . implode(' AND ', $w) . ' ORDER BY id DESC', $p)->fetchAll()); }
  if ($m === 'DELETE') { q($pdo, 'DELETE FROM portfolio WHERE id=? AND eleve_id=?', [$id, $eid]); log_a('portfolio_supprime', "pf#$id"); jout(['ok' => true]); }
  need($b, ['titre', 'type']); if (!in_array($b['type'], ['project', 'research', 'writing', 'certificate', 'achievement', 'skill'])) jout(['error' => 'required'], 422);
  $up = save_upload('fichier', 'portfolio', ['pdf', 'doc', 'docx', 'ppt', 'pptx', 'png', 'jpg', 'jpeg', 'mp3', 'mp4', 'txt'], 10 * 1024 * 1024); $mid = nul($b['matiere_id'] ?? null); $yr = preg_match('/^\d{4}\/\d{4}$/', $b['annee_scolaire'] ?? '') ? $b['annee_scolaire'] : $cur;
  if ($id) {
    if (!q($pdo, 'SELECT 1 FROM portfolio WHERE id=? AND eleve_id=?', [$id, $eid])->fetch()) jout(['error' => 'not_found'], 404);
    q($pdo, 'UPDATE portfolio SET titre=?,type=?,description=?,annee_scolaire=?,matiere_id=? WHERE id=?', [trim($b['titre']), $b['type'], nul(mb_substr($b['description'] ?? '', 0, 600)), $yr, $mid, $id]);
    if ($up) q($pdo, 'UPDATE portfolio SET fichier=?,fichier_nom=? WHERE id=?', [$up[0], $up[1], $id]); log_a('portfolio_modifie', "pf#$id"); jout(['ok' => true]);
  }
  q($pdo, 'INSERT INTO portfolio (eleve_id,titre,type,description,annee_scolaire,matiere_id,fichier,fichier_nom) VALUES (?,?,?,?,?,?,?,?)', [$eid, trim($b['titre']), $b['type'], nul(mb_substr($b['description'] ?? '', 0, 600)), $yr, $mid, $up[0] ?? null, $up[1] ?? null]); log_a('portfolio_ajoute', trim($b['titre'])); jout(['id' => $pdo->lastInsertId()], 201);

case 'notifications':
  $pf = prefs($pdo, $uid); $read = array_flip(q($pdo, 'SELECT cle FROM eleve_notif_lues WHERE utilisateur_id=?', [$uid])->fetchAll(PDO::FETCH_COLUMN)); $it = [];
  if ($m === 'POST' && $a === 'read') { q($pdo, 'INSERT IGNORE INTO eleve_notif_lues VALUES (?,?)', [$uid, substr($b['key'] ?? '', 0, 60)]); if (str_starts_with($b['key'] ?? '', 'adm:')) q($pdo, 'UPDATE notification_destinataires SET lu_le=NOW() WHERE notification_id=? AND utilisateur_id=? AND lu_le IS NULL', [(int)substr($b['key'], 4), $uid]); jout(['ok' => true]); }
  foreach (q($pdo, "SELECT x.id,x.titre,x.date_limite,x.remedial,x.cree_le,ee.statut,ee.note,ee.rendu_le FROM exercice_eleves ee JOIN exercices x ON x.id=ee.exercice_id WHERE ee.eleve_id=? AND x.statut='publie' ORDER BY x.id DESC LIMIT 14", [$eid])->fetchAll() as $x) {
    if ($x['statut'] === 'assigne') {
      if ($pf['notif_exercices']) $it[] = ['key' => "ex:{$x['id']}", 'kind' => $x['remedial'] ? 'ai' : 'new_ex', 'b' => $x['titre'], 'dt' => $x['cree_le'], 'link' => "#/exercises/{$x['id']}"];
      if ($pf['notif_rappels'] && $x['date_limite'] && strtotime($x['date_limite']) <= strtotime('+3 days')) $it[] = ['key' => "rem:{$x['id']}", 'kind' => 'reminder', 'b' => $x['titre'], 'dt' => $x['date_limite'] . ' 08:00:00', 'link' => "#/exercises/{$x['id']}", 'late' => strtotime($x['date_limite']) < strtotime('today')];
    } elseif ($x['statut'] === 'corrige' && $pf['notif_resultats']) $it[] = ['key' => "res:{$x['id']}", 'kind' => 'result', 'b' => $x['titre'] . ': ' . $x['note'] . '%', 'dt' => $x['rendu_le'] ?: $x['cree_le'], 'link' => "#/exercises/{$x['id']}"];
  }
  if ($pf['notif_feedback']) {
    foreach (q($pdo, 'SELECT n.id,u.nom b,n.cree_le dt FROM notes_eleves n JOIN utilisateurs u ON u.id=n.enseignant_id WHERE n.eleve_id=? AND n.partage=1 ORDER BY n.id DESC LIMIT 4', [$eid])->fetchAll() as $x) $it[] = ['key' => "note:{$x['id']}", 'kind' => 'feedback', 'b' => $x['b'], 'dt' => $x['dt'], 'link' => '#/subjects'];
    foreach (q($pdo, "SELECT ev.id,u.nom b,ev.cree_le dt FROM evaluations ev JOIN utilisateurs u ON u.id=ev.enseignant_id WHERE ev.eleve_id=? AND ev.commentaire IS NOT NULL AND ev.commentaire NOT LIKE 'Exercise:%' ORDER BY ev.cree_le DESC LIMIT 3", [$eid])->fetchAll() as $x) $it[] = ['key' => "evc:{$x['id']}", 'kind' => 'feedback', 'b' => $x['b'], 'dt' => $x['dt'], 'link' => '#/subjects'];
  }
  if ($pf['notif_badges']) foreach (q($pdo, 'SELECT code,obtenu_le FROM eleve_badges WHERE eleve_id=? ORDER BY obtenu_le DESC LIMIT 4', [$eid])->fetchAll() as $x) $it[] = ['key' => "bd:{$x['code']}", 'kind' => 'badge', 'b' => $x['code'], 'dt' => $x['obtenu_le'], 'link' => '#/portfolio'];
  foreach (q($pdo, "SELECT n.id,n.titre,n.message,n.envoyee_le dt,d.lu_le FROM notification_destinataires d JOIN notifications n ON n.id=d.notification_id WHERE d.utilisateur_id=? AND n.statut='envoyee' ORDER BY n.id DESC LIMIT 5", [$uid])->fetchAll() as $x) $it[] = ['key' => "adm:{$x['id']}", 'kind' => 'admin', 'b' => $x['titre'], 'msg' => $x['message'], 'dt' => $x['dt'], 'link' => '', 'adm_read' => $x['lu_le'] !== null];
  foreach ($it as &$i) $i['read'] = isset($read[$i['key']]) || !empty($i['adm_read']); unset($i);
  if ($m === 'POST' && $a === 'readall') { foreach ($it as $i) q($pdo, 'INSERT IGNORE INTO eleve_notif_lues VALUES (?,?)', [$uid, $i['key']]); q($pdo, 'UPDATE notification_destinataires SET lu_le=NOW() WHERE utilisateur_id=? AND lu_le IS NULL', [$uid]); jout(['ok' => true]); }
  usort($it, fn($x, $y) => strcmp($y['dt'], $x['dt'])); jout(['items' => $it, 'unread' => count(array_filter($it, fn($i) => !$i['read']))]);

case 'search':
  $x = trim($_GET['q'] ?? ''); if (strlen($x) < 2) jout(['exercises' => [], 'lessons' => []]); $l = "%$x%"; $p = profile_row($pdo, $eid);
  jout(['exercises' => q($pdo, "SELECT x.id,x.titre,ee.statut FROM exercice_eleves ee JOIN exercices x ON x.id=ee.exercice_id WHERE ee.eleve_id=? AND x.statut='publie' AND x.titre LIKE ? LIMIT 5", [$eid, $l])->fetchAll(),
    'lessons' => ($p['cycle'] ?? null) ? q($pdo, "SELECT c.id,c.titre,c.matiere_id FROM cours c WHERE c.statut='actif' AND c.cycle=? AND c.niveau<=? AND c.titre LIKE ? LIMIT 5", [$p['cycle'], $p['niveau'], $l])->fetchAll() : []]);

case 'settings':
  if ($m === 'GET' && $a === 'export') {   // droit d'accès : l'élève peut télécharger toutes ses données
    $o = ['profile' => profile_row($pdo, $eid), 'school_path' => inscriptions($pdo, $eid), 'results' => evals($pdo, $eid), 'portfolio' => q($pdo, 'SELECT titre,type,description,annee_scolaire,cree_le FROM portfolio WHERE eleve_id=?', [$eid])->fetchAll(), 'exercises' => q($pdo, 'SELECT exercice_id,statut,note,rendu_le FROM exercice_eleves WHERE eleve_id=?', [$eid])->fetchAll()];
    log_a('export_donnees_eleve'); header('Content-Type: application/json'); header('Content-Disposition: attachment; filename="my_lumetra_data.json"'); echo json_encode($o, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT); exit;
  }
  if ($m === 'GET') jout(['prefs' => prefs($pdo, $uid), 'user' => q($pdo, 'SELECT nom,email,avatar,derniere_connexion,cree_le FROM utilisateurs WHERE id=?', [$uid])->fetch()]);
  if ($m === 'PUT') { prefs($pdo, $uid); foreach (['notif_exercices', 'notif_resultats', 'notif_feedback', 'notif_rappels', 'notif_badges', 'portfolio_visible'] as $k) q($pdo, "UPDATE eleve_prefs SET $k=? WHERE utilisateur_id=?", [!empty($b[$k]) ? 1 : 0, $uid]); log_a('preferences_modifiees'); jout(['ok' => true]); }
  if ($m === 'POST' && $a === 'avatar') { $up = save_upload('avatar', 'avatars', ['png', 'jpg', 'jpeg', 'webp'], 2 * 1024 * 1024); if (!$up) jout(['error' => 'required'], 422); q($pdo, 'UPDATE utilisateurs SET avatar=? WHERE id=?', [$up[0], $uid]); log_a('avatar_modifie'); jout(['avatar' => $up[0]]); }
  if ($m === 'POST' && $a === 'password') {
    need($b, ['old', 'new']); if (!password_verify($b['old'], q($pdo, 'SELECT mot_de_passe FROM utilisateurs WHERE id=?', [$uid])->fetchColumn())) jout(['error' => 'invalid_login'], 401);
    if (strlen($b['new']) < (int)param('password_min', 6)) jout(['error' => 'pwd_short'], 422);
    q($pdo, 'UPDATE utilisateurs SET mot_de_passe=?, api_token=NULL WHERE id=?', [password_hash($b['new'], PASSWORD_DEFAULT), $uid]); log_a('mot_de_passe_change'); jout(['ok' => true]);
  }
  break;
}
jout(['error' => 'not_found'], 404);
