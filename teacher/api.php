<?php
// API JSON de l'espace enseignant. Un enseignant ne voit que les élèves des classes qui lui sont affectées.
require '../inc.php';
$u = must_login(); csrf_check();
if (($u['role'] ?? '') !== 'enseignant') jout(['error' => 'forbidden'], 403);
$me = (int)$u['id'];
if (q($pdo, 'SELECT statut FROM utilisateurs WHERE id=?', [$me])->fetchColumn() !== 'actif') { session_destroy(); jout(['error' => 'unauthenticated'], 401); }
$r = $_GET['r'] ?? ''; $m = $_SERVER['REQUEST_METHOD']; $id = (int)($_GET['id'] ?? 0); $a = $_GET['a'] ?? ''; $b = inp();
const SKILLS = ['grammar', 'vocabulary', 'reading', 'writing', 'listening'];
const TPL = [
  'grammar' => [['Fill in the blanks – verb tenses', 'Short fill-in-the-blank set on the tenses the student mixes up.'], ['Sentence transformation', 'Rewrite sentences from present to past with irregular verbs.'], ['Choose the correct form', 'Multiple-choice review of the lesson rule.']],
  'vocabulary' => [['Word families practice', 'Matching and gap-fill activities on the unit vocabulary.'], ['Picture-word matching', 'Match words with images and use them in sentences.'], ['Vocabulary quiz', 'Quick quiz on the last two units.']],
  'reading' => [['Short text comprehension', 'Two short texts with guided questions on main ideas.'], ['Find the details', 'Scan a text and answer true/false questions.'], ['Read and order', 'Put the sentences of a story in the right order.']],
  'writing' => [['Guided paragraph writing', 'Write a 6-sentence paragraph using a model and a checklist.'], ['Correct the mistakes', 'Find and correct mistakes in a short paragraph.'], ['Describe a picture', 'Write 5 sentences describing an image.']],
];
const ADV = ['grammar' => ['Advanced: conditionals', 'Challenge set on first and second conditionals.'], 'vocabulary' => ['Advanced: phrasal verbs', 'Use 10 phrasal verbs in context.'], 'reading' => ['Advanced: inference reading', 'Longer text with inference questions.'], 'writing' => ['Advanced: opinion essay', 'Write a short opinion text with arguments.']];

function mean(array $x) { return $x ? array_sum($x) / count($x) : null; }
function rnd($v, int $d = 1) { return $v === null ? null : round($v, $d); }
function year_range(string $y): array { [$p, $s] = explode('/', $y); return ["$p-09-01 00:00:00", "$s-08-31 23:59:59"]; }
function year_label(string $d): string { $t = strtotime($d); $y = (int)date('Y', $t); return (int)date('n', $t) >= 9 ? "$y/" . ($y + 1) : ($y - 1) . "/$y"; }
function sel_year(): string { $y = $_GET['annee'] ?? ''; return preg_match('/^\d{4}\/\d{4}$/', $y) ? $y : param('current_year', '2026/2027'); }
function my_classes(PDO $pdo, int $me): array {
  return q($pdo, "SELECT c.id,c.nom,c.cycle,c.niveau,(SELECT COUNT(*) FROM inscriptions i WHERE i.classe_id=c.id AND i.statut='en_cours') nb FROM classes c WHERE c.enseignant_id=? ORDER BY c.cycle,c.niveau,c.nom", [$me])->fetchAll();
}
function my_students(PDO $pdo, int $me, int $classe = 0, int $eleve = 0): array {
  $w = ''; $p = [$me];
  if ($classe) { $w .= ' AND c.id=?'; $p[] = $classe; }
  if ($eleve) { $w .= ' AND el.id=?'; $p[] = $eleve; }
  return q($pdo, "SELECT el.id,el.code_lumetra,el.nom,el.prenom,el.sexe,el.date_naissance,el.cree_le,i.classe_id,i.annee_scolaire,i.cycle,i.niveau,i.etablissement_id,c.nom AS classe,e.nom AS ecole
    FROM eleves el JOIN inscriptions i ON i.eleve_id=el.id AND i.id=(SELECT MAX(id) FROM inscriptions WHERE eleve_id=el.id)
    JOIN classes c ON c.id=i.classe_id AND c.enseignant_id=? JOIN etablissements e ON e.id=i.etablissement_id
    WHERE el.statut<>'interrompu'$w ORDER BY el.nom,el.prenom", $p)->fetchAll();
}
function must_see(PDO $pdo, int $me, int $eleve) { if (!my_students($pdo, $me, 0, $eleve)) jout(['error' => 'forbidden'], 403); }
function in_list(array $ids): string { return $ids ? implode(',', array_map('intval', $ids)) : '0'; }

// statistiques calculées uniquement à partir des évaluations réelles
function stats_for(PDO $pdo, array $eids, string $from, string $to): array {
  if (!$eids) return []; $o = [];
  foreach (q($pdo, 'SELECT eleve_id,matiere,note FROM evaluations WHERE eleve_id IN (' . in_list($eids) . ') AND cree_le BETWEEN ? AND ? ORDER BY cree_le,id', [$from, $to])->fetchAll() as $x) {
    $o[$x['eleve_id']]['seq'][] = (float)$x['note']; $o[$x['eleve_id']]['by'][$x['matiere']][] = (float)$x['note'];
  }
  foreach ($o as &$e) {
    $n = count($e['seq']); $e['n'] = $n; $e['avg'] = rnd(mean($e['seq'])); $h = intdiv($n, 2);
    $e['delta'] = $n >= 4 ? rnd(mean(array_slice($e['seq'], $h)) - mean(array_slice($e['seq'], 0, $h))) : 0;
    $e['low5'] = count(array_filter(array_slice($e['seq'], -5), fn($v) => $v < 50));
    $e['skills'] = array_map(fn($l) => rnd(mean($l)), $e['by']);
  }
  return $o;
}
// classification pédagogique : plusieurs indices (moyenne, tendance, notes faibles récentes), pas une seule note
function classify(?array $e): string {
  if (!$e || !$e['n']) return 'no_data';
  if ($e['avg'] < 50 || $e['low5'] >= 3) return 'individual_followup';
  if ($e['avg'] < 70 || $e['delta'] <= -10) return 'needs_support';
  if ($e['avg'] >= 85 && $e['delta'] >= -3) return 'excellent_progress';
  return 'good_progress';
}
function enrich(PDO $pdo, array $stu, string $from, string $to): array {
  $ids = array_column($stu, 'id'); $st = stats_for($pdo, $ids, $from, $to); $ov = [];
  if ($ids) foreach (q($pdo, 'SELECT c.eleve_id,c.etiquette,c.motif,c.cree_le,u.nom FROM ia_classements c JOIN utilisateurs u ON u.id=c.enseignant_id WHERE c.eleve_id IN (' . in_list($ids) . ') ORDER BY c.id')->fetchAll() as $x) $ov[$x['eleve_id']] = $x;
  foreach ($stu as &$s) {
    $e = $st[$s['id']] ?? null; $s['auto'] = classify($e); $s['manual'] = isset($ov[$s['id']]); $s['override'] = $ov[$s['id']] ?? null;
    $s['cls'] = $s['manual'] ? $ov[$s['id']]['etiquette'] : $s['auto'];
    $s['avg'] = $e['avg'] ?? null; $s['n'] = $e['n'] ?? 0; $s['delta'] = $e['delta'] ?? 0; $s['low5'] = $e['low5'] ?? 0; $s['skills'] = $e['skills'] ?? [];
  }
  return $stu;
}
function insights(array $stu, array $classes): array {
  $out = []; $cn = array_column($classes, 'nom', 'id'); $byc = [];
  foreach ($stu as $s) $byc[$s['classe_id']][] = $s;
  foreach ($byc as $cid => $list) foreach (SKILLS as $sk) {
    $weak = array_values(array_filter($list, fn($s) => isset($s['skills'][$sk]) && $s['skills'][$sk] < 60));
    if (count($weak) >= 2) $out[] = ['type' => 'difficulty', 'skill' => $sk, 'class' => $cn[$cid] ?? '', 'count' => count($weak), 'students' => array_map(fn($s) => $s['prenom'] . ' ' . $s['nom'], array_slice($weak, 0, 5))];
  }
  foreach ($stu as $s) {
    if ($s['cls'] === 'individual_followup') $out[] = ['type' => 'support', 'student' => $s['prenom'] . ' ' . $s['nom'], 'id' => $s['id'], 'avg' => $s['avg']];
    if ($s['delta'] >= 15) $out[] = ['type' => 'improvement', 'student' => $s['prenom'] . ' ' . $s['nom'], 'id' => $s['id'], 'delta' => $s['delta']];
  }
  $ord = ['difficulty' => 0, 'support' => 1, 'improvement' => 2];
  usort($out, fn($x, $y) => [$ord[$x['type']], -($x['count'] ?? 0)] <=> [$ord[$y['type']], -($y['count'] ?? 0)]);
  return $out;
}
function prefs(PDO $pdo, int $me): array { q($pdo, 'INSERT IGNORE INTO enseignant_prefs (enseignant_id) VALUES (?)', [$me]); return q($pdo, 'SELECT * FROM enseignant_prefs WHERE enseignant_id=?', [$me])->fetch(); }
function impact_for(PDO $pdo, array $s): array {
  $f = fn($op) => q($pdo, "SELECT AVG(note) FROM evaluations WHERE eleve_id=? AND matiere=? AND cree_le $op ?", [$s['eleve_id'], $s['type'], $s['revu_le']])->fetchColumn();
  $bf = $f('<'); $af = $f('>=');
  return ['before' => $bf === null ? null : rnd((float)$bf), 'after' => $af === null ? null : rnd((float)$af)];
}
function csv_multi(string $name, array $tables) {
  header('Content-Type: text/csv; charset=utf-8'); header("Content-Disposition: attachment; filename=\"$name.csv\""); echo "\xEF\xBB\xBF"; $f = fopen('php://output', 'w');
  foreach ($tables as $t) { fputcsv($f, [$t['title']], ';'); fputcsv($f, $t['cols'], ';'); foreach ($t['rows'] as $r) fputcsv($f, array_map(fn($c) => $r[$c] ?? '', $t['cols']), ';'); fputcsv($f, [''], ';'); } exit;
}
function skills_table(array $stu, array $skills = SKILLS): array {
  $o = []; foreach ($skills as $sk) { $v = array_filter(array_map(fn($s) => $s['skills'][$sk] ?? null, $stu), fn($x) => $x !== null); $o[$sk] = rnd(mean(array_values($v))); } return $o;
}
// début de période / situation actuelle, par compétence (premier tiers vs dernier tiers des évaluations)
function period_skills(array $rows): array {
  $by = []; foreach ($rows as $x) $by[$x['matiere']][] = (float)$x['note']; $o = [];
  foreach ($by as $sk => $l) {
    $n = count($l); $k = max(1, intdiv($n, 3));
    $o[$sk] = ['avg' => rnd(mean($l)), 'start' => $n >= 2 ? rnd(mean(array_slice($l, 0, $k))) : null, 'current' => $n >= 2 ? rnd(mean(array_slice($l, -$k))) : rnd(mean($l)), 'n' => $n];
    $o[$sk]['delta'] = $o[$sk]['start'] === null ? null : rnd($o[$sk]['current'] - $o[$sk]['start']);
  }
  return $o;
}
function build_report(PDO $pdo, int $me, string $type, array $p): array {
  $y = $p['annee'] ?? param('current_year', '2026/2027'); [$f, $t] = year_range($y); $classes = my_classes($pdo, $me); $T = [];
  if ($type === 'student') {
    $eid = (int)($p['eleve'] ?? 0); must_see($pdo, $me, $eid); $s = enrich($pdo, my_students($pdo, $me, 0, $eid), $f, $t)[0];
    $T[] = ['title' => 'student', 'cols' => ['field', 'value'], 'rows' => [['field' => 'name', 'value' => $s['prenom'] . ' ' . $s['nom']], ['field' => 'code', 'value' => $s['code_lumetra']], ['field' => 'class', 'value' => $s['classe']], ['field' => 'school', 'value' => $s['ecole']], ['field' => 'year', 'value' => $y], ['field' => 'average', 'value' => $s['avg']], ['field' => 'classification', 'value' => $s['cls']]]];
    $T[] = ['title' => 'skills', 'cols' => ['skill', 'average'], 'rows' => array_map(fn($k, $v) => ['skill' => $k, 'average' => $v], array_keys($s['skills']), $s['skills'])];
    $T[] = ['title' => 'history', 'cols' => ['year', 'school', 'level', 'average'], 'rows' => array_map(function ($x) use ($pdo, $eid) { $av = q($pdo, "SELECT AVG(note) FROM evaluations WHERE eleve_id=? AND cree_le BETWEEN ? AND ?", array_merge([$eid], year_range($x['annee_scolaire'])))->fetchColumn(); return ['year' => $x['annee_scolaire'], 'school' => $x['ecole'], 'level' => $x['cycle'] . ' ' . $x['niveau'], 'average' => rnd($av === null ? null : (float)$av)]; }, q($pdo, 'SELECT i.annee_scolaire,i.cycle,i.niveau,e.nom ecole FROM inscriptions i JOIN etablissements e ON e.id=i.etablissement_id WHERE i.eleve_id=? ORDER BY i.id', [$eid])->fetchAll())];
    $T[] = ['title' => 'results', 'cols' => ['date', 'skill', 'score', 'comment'], 'rows' => array_map(fn($x) => ['date' => substr($x['cree_le'], 0, 10), 'skill' => $x['matiere'], 'score' => $x['note'], 'comment' => $x['commentaire']], q($pdo, 'SELECT matiere,note,commentaire,cree_le FROM evaluations WHERE eleve_id=? AND cree_le BETWEEN ? AND ? ORDER BY cree_le DESC LIMIT 40', [$eid, $f, $t])->fetchAll())];
    return ['title' => 'r_student', 'tables' => $T];
  }
  $cid = (int)($p['classe'] ?? 0); $stu = enrich($pdo, my_students($pdo, $me, $cid), $f, $t);
  if ($type === 'class') {
    $T[] = ['title' => 'students', 'cols' => ['student', 'average', 'trend', 'classification', 'weakest'], 'rows' => array_map(function ($s) { asort($s['skills']); return ['student' => $s['prenom'] . ' ' . $s['nom'], 'average' => $s['avg'], 'trend' => $s['delta'], 'classification' => $s['cls'], 'weakest' => $s['skills'] ? array_key_first($s['skills']) : '']; }, $stu)];
    $T[] = ['title' => 'skills', 'cols' => ['skill', 'average'], 'rows' => array_map(fn($k, $v) => ['skill' => $k, 'average' => $v], SKILLS, skills_table($stu))];
    return ['title' => 'r_class', 'tables' => $T];
  }
  if ($type === 'subject') {
    $sk = in_array($p['skill'] ?? '', SKILLS) ? $p['skill'] : 'grammar'; $rows = [];
    foreach ($classes as $c) { $l = array_values(array_filter($stu = enrich($pdo, my_students($pdo, $me, $c['id']), $f, $t), fn($s) => isset($s['skills'][$sk]))); $rows[] = ['class' => $c['nom'], 'students' => count($l), 'average' => rnd(mean(array_map(fn($s) => $s['skills'][$sk], $l))), 'below_60' => count(array_filter($l, fn($s) => $s['skills'][$sk] < 60))]; }
    return ['title' => 'r_subject', 'tables' => [['title' => $sk, 'cols' => ['class', 'students', 'average', 'below_60'], 'rows' => $rows]]];
  }
  if ($type === 'progress') {
    $ids = array_column($stu, 'id'); if (!empty($p['eleve'])) { must_see($pdo, $me, (int)$p['eleve']); $ids = [(int)$p['eleve']]; }
    $rows = $ids ? q($pdo, 'SELECT matiere,note FROM evaluations WHERE eleve_id IN (' . in_list($ids) . ') AND cree_le BETWEEN ? AND ? ORDER BY cree_le,id', [$f, $t])->fetchAll() : [];
    $ps = period_skills($rows);
    return ['title' => 'r_progress', 'tables' => [['title' => $y, 'cols' => ['skill', 'start', 'current', 'change'], 'rows' => array_map(fn($k, $v) => ['skill' => $k, 'start' => $v['start'], 'current' => $v['current'], 'change' => $v['delta']], array_keys($ps), $ps)]]];
  }
  if ($type === 'skills') {
    return ['title' => 'r_skills', 'tables' => [['title' => 'skills', 'cols' => array_merge(['student'], SKILLS), 'rows' => array_map(fn($s) => array_merge(['student' => $s['prenom'] . ' ' . $s['nom']], array_map(fn($k) => $s['skills'][$k] ?? null, array_combine(SKILLS, SKILLS))), $stu)]]];
  }
  $rows = []; $ids = array_column(my_students($pdo, $me), 'id');
  foreach (q($pdo, "SELECT s.*,el.prenom,el.nom FROM suggestions_ia s JOIN eleves el ON el.id=s.eleve_id WHERE s.enseignant_id=? AND s.statut IN ('acceptee','modifiee') AND s.revu_le IS NOT NULL ORDER BY s.revu_le DESC", [$me])->fetchAll() as $s) {
    $im = impact_for($pdo, $s); $rows[] = ['student' => $s['prenom'] . ' ' . $s['nom'], 'skill' => $s['type'], 'activity' => $s['titre'], 'reviewed' => substr($s['revu_le'], 0, 10), 'before' => $im['before'], 'after' => $im['after'], 'change' => $im['before'] !== null && $im['after'] !== null ? rnd($im['after'] - $im['before']) : null];
  }
  return ['title' => 'r_intervention', 'tables' => [['title' => 'intervention', 'cols' => ['student', 'skill', 'activity', 'reviewed', 'before', 'after', 'change'], 'rows' => $rows]]];
}
function new_remedial(PDO $pdo, int $me, array $s, string $titre, string $desc): int {
  $i = q($pdo, 'SELECT cycle,niveau,classe_id FROM inscriptions WHERE eleve_id=? ORDER BY id DESC LIMIT 1', [$s['eleve_id']])->fetch();
  $ty = ['grammar' => 'fill', 'vocabulary' => 'matching', 'reading' => 'reading', 'writing' => 'writing'][$s['type']] ?? 'writing';
  q($pdo, "INSERT INTO exercices (enseignant_id,competence,cycle,niveau,classe_id,titre,consignes,type,difficulte,date_limite,statut,remedial) VALUES (?,?,?,?,?,?,?,?, 'easy', DATE_ADD(CURDATE(), INTERVAL 7 DAY), 'publie', 1)", [$me, $s['type'], $i['cycle'], $i['niveau'], $i['classe_id'], $titre, $desc, $ty]);
  $xid = (int)$pdo->lastInsertId();
  q($pdo, 'INSERT INTO exercice_questions (exercice_id,ordre,enonce,points) VALUES (?,1,?,1)', [$xid, $desc]);
  q($pdo, 'INSERT INTO exercice_eleves (exercice_id,eleve_id) VALUES (?,?)', [$xid, $s['eleve_id']]);
  return $xid;
}

switch ($r) {

case 'lookups':
  $me_row = q($pdo, 'SELECT u.nom,u.email,u.specialite,e.nom AS ecole FROM utilisateurs u LEFT JOIN etablissements e ON e.id=u.etablissement_id WHERE u.id=?', [$me])->fetch();
  jout(['profile' => $me_row, 'classes' => my_classes($pdo, $me), 'years' => q($pdo, 'SELECT libelle FROM annees_scolaires ORDER BY libelle DESC')->fetchAll(PDO::FETCH_COLUMN), 'current_year' => param('current_year', '2026/2027'),
    'subjects' => q($pdo, 'SELECT m.* FROM matieres m JOIN enseignant_matieres em ON em.matiere_id=m.id WHERE em.enseignant_id=?', [$me])->fetchAll(), 'prefs' => prefs($pdo, $me)]);

case 'search':
  $x = trim($_GET['q'] ?? ''); $o = ['students' => [], 'classes' => []]; if (strlen($x) < 2) jout($o); $x = mb_strtolower($x);
  foreach (my_students($pdo, $me) as $s) if (str_contains(mb_strtolower($s['prenom'] . ' ' . $s['nom'] . ' ' . $s['code_lumetra']), $x) && count($o['students']) < 6) $o['students'][] = ['id' => $s['id'], 'name' => $s['prenom'] . ' ' . $s['nom'], 'classe' => $s['classe']];
  foreach (my_classes($pdo, $me) as $c) if (str_contains(mb_strtolower($c['nom']), $x)) $o['classes'][] = ['id' => $c['id'], 'name' => $c['nom']];
  jout($o);

// ------------------------------------------------------------ tableau de bord
case 'dashboard':
  [$f, $t] = year_range(sel_year()); $cls = my_classes($pdo, $me); $stu = enrich($pdo, my_students($pdo, $me), $f, $t);
  $dist = ['excellent_progress' => 0, 'good_progress' => 0, 'needs_support' => 0, 'individual_followup' => 0, 'no_data' => 0]; foreach ($stu as $s) $dist[$s['cls']]++;
  $co = []; foreach ($cls as $c) { $v = array_values(array_filter(array_map(fn($s) => $s['classe_id'] == $c['id'] ? $s['avg'] : null, $stu), fn($x) => $x !== null)); $co[] = ['id' => $c['id'], 'nom' => $c['nom'], 'cycle' => $c['cycle'], 'niveau' => $c['niveau'], 'nb' => $c['nb'], 'avg' => rnd(mean($v))]; }
  $pend = (int)q($pdo, "SELECT COUNT(*) FROM exercice_eleves ee JOIN exercices x ON x.id=ee.exercice_id WHERE x.enseignant_id=? AND ee.statut='rendu'", [$me])->fetchColumn();
  $act = array_merge(
    q($pdo, "SELECT 'submission' k, CONCAT(el.prenom,' ',el.nom) a, x.titre b, ee.rendu_le dt FROM exercice_eleves ee JOIN exercices x ON x.id=ee.exercice_id JOIN eleves el ON el.id=ee.eleve_id WHERE x.enseignant_id=? AND ee.rendu_le IS NOT NULL ORDER BY ee.rendu_le DESC LIMIT 4", [$me])->fetchAll(),
    q($pdo, "SELECT 'action' k, action a, objet b, cree_le dt FROM audit_log WHERE utilisateur_id=? AND action NOT LIKE 'web_%' ORDER BY id DESC LIMIT 4", [$me])->fetchAll());
  usort($act, fn($x, $y) => strcmp($y['dt'], $x['dt']));
  $avgs = array_values(array_filter(array_column($stu, 'avg'), fn($v) => $v !== null));
  jout(['stats' => ['classes' => count($cls), 'students' => count($stu), 'avg' => rnd(mean($avgs)), 'at_risk' => $dist['needs_support'] + $dist['individual_followup'], 'pending' => $pend, 'top' => $dist['excellent_progress']],
    'class_overview' => $co, 'dist' => $dist, 'insights' => array_slice(insights($stu, $cls), 0, 4), 'activity' => array_slice($act, 0, 6)]);

// ------------------------------------------------------------ classes
case 'classes':
  [$f, $t] = year_range(sel_year()); $cls = my_classes($pdo, $me);
  if ($id) {
    $c = q($pdo, 'SELECT c.*,e.nom AS ecole FROM classes c JOIN etablissements e ON e.id=c.etablissement_id WHERE c.id=? AND c.enseignant_id=?', [$id, $me])->fetch(); if (!$c) jout(['error' => 'not_found'], 404);
    $stu = enrich($pdo, my_students($pdo, $me, $id), $f, $t); $sort = $_GET['sort'] ?? 'name';
    if ($sort === 'score') usort($stu, fn($x, $y) => ($y['avg'] ?? -1) <=> ($x['avg'] ?? -1)); elseif ($sort === 'progress') usort($stu, fn($x, $y) => $y['delta'] <=> $x['delta']);
    $sk = skills_table($stu); $av = array_values(array_filter(array_column($stu, 'avg'), fn($v) => $v !== null));
    jout(['class' => $c, 'students' => $stu, 'avg' => rnd(mean($av)), 'skills' => $sk, 'acquired' => array_keys(array_filter($sk, fn($v) => $v !== null && $v >= 70)), 'difficulties' => array_keys(array_filter($sk, fn($v) => $v !== null && $v < 60)),
      'at_risk' => array_values(array_filter($stu, fn($s) => in_array($s['cls'], ['needs_support', 'individual_followup']))),
      'exercises' => q($pdo, "SELECT x.id,x.titre,x.competence,x.type,x.date_limite,x.statut,(SELECT COUNT(*) FROM exercice_eleves e WHERE e.exercice_id=x.id) assignes,(SELECT COUNT(*) FROM exercice_eleves e WHERE e.exercice_id=x.id AND e.statut<>'assigne') rendus FROM exercices x WHERE x.enseignant_id=? AND x.classe_id=? ORDER BY x.id DESC", [$me, $id])->fetchAll()]);
  }
  $stu = enrich($pdo, my_students($pdo, $me), $f, $t);
  jout(array_map(function ($c) use ($stu) { $v = array_values(array_filter(array_map(fn($s) => $s['classe_id'] == $c['id'] ? $s['avg'] : null, $stu), fn($x) => $x !== null)); $c['avg'] = rnd(mean($v)); $c['at_risk'] = count(array_filter($stu, fn($s) => $s['classe_id'] == $c['id'] && in_array($s['cls'], ['needs_support', 'individual_followup']))); return $c; }, $cls));

// ------------------------------------------------------------ élèves
case 'students':
  [$f, $t] = year_range(sel_year());
  if ($m === 'GET' && $id) {
    $st = my_students($pdo, $me, 0, $id); if (!$st) jout(['error' => 'forbidden'], 403);
    $s = enrich($pdo, $st, $f, $t)[0]; log_a('eleve_consulte_prof', "eleve#$id");
    $ins = q($pdo, 'SELECT i.annee_scolaire,i.cycle,i.niveau,i.statut,e.nom ecole,c.nom classe FROM inscriptions i JOIN etablissements e ON e.id=i.etablissement_id LEFT JOIN classes c ON c.id=i.classe_id WHERE i.eleve_id=? ORDER BY i.id', [$id])->fetchAll();
    $evs = q($pdo, 'SELECT ev.id,ev.matiere,ev.note,ev.commentaire,ev.cree_le,u.nom AS enseignant FROM evaluations ev JOIN utilisateurs u ON u.id=ev.enseignant_id WHERE ev.eleve_id=? ORDER BY ev.cree_le,ev.id', [$id])->fetchAll();
    $Y = []; foreach ($ins as $i) $Y[$i['annee_scolaire']] = ['annee' => $i['annee_scolaire'], 'ecole' => $i['ecole'], 'cycle' => $i['cycle'], 'niveau' => $i['niveau'], 'classe' => $i['classe'], 'statut' => $i['statut'], 'by' => []];
    foreach ($evs as $e) { $y = year_label($e['cree_le']); $Y[$y] = $Y[$y] ?? ['annee' => $y, 'by' => []]; $Y[$y]['by'][$e['matiere']][] = (float)$e['note']; }
    ksort($Y); $hist = [];
    foreach ($Y as $h) { $sk = array_map(fn($l) => rnd(mean($l)), $h['by']); $all = array_merge(...array_values($h['by'] ?: [[]])); unset($h['by']); $h['skills'] = $sk; $h['avg'] = rnd(mean($all)); $h['n'] = count($all); $h['weak'] = array_keys(array_filter($sk, fn($v) => $v < 60)); $h['strong'] = array_keys(array_filter($sk, fn($v) => $v >= 75)); $hist[] = $h; }
    jout(['student' => $s, 'history' => $hist, 'skills' => $s['skills'], 'strong' => array_keys(array_filter($s['skills'], fn($v) => $v >= 75)), 'mastered' => array_keys(array_filter($s['skills'], fn($v) => $v >= 80)), 'weak' => array_keys(array_filter($s['skills'], fn($v) => $v < 60)),
      'notes' => q($pdo, 'SELECT n.id,n.texte,n.recommandation,n.partage,n.cree_le,u.nom AS auteur FROM notes_eleves n JOIN utilisateurs u ON u.id=n.enseignant_id WHERE n.eleve_id=? ORDER BY n.id DESC', [$id])->fetchAll(),
      'results' => array_slice(array_reverse($evs), 0, 40),
      'exercises' => q($pdo, 'SELECT x.id,x.titre,x.competence,x.type,x.date_limite,ee.statut,ee.note,ee.temps_sec,ee.rendu_le FROM exercice_eleves ee JOIN exercices x ON x.id=ee.exercice_id WHERE ee.eleve_id=? AND x.enseignant_id=? ORDER BY x.id DESC', [$id, $me])->fetchAll(),
      'suggestions' => q($pdo, 'SELECT id,type,titre,statut,cree_le FROM suggestions_ia WHERE eleve_id=? ORDER BY id DESC LIMIT 8', [$id])->fetchAll(),
      'reports' => q($pdo, 'SELECT id,type,titre,cree_le FROM rapports_eleves WHERE eleve_id=? ORDER BY id DESC', [$id])->fetchAll()]);
  }
  if ($m === 'GET') {
    $stu = enrich($pdo, my_students($pdo, $me, (int)($_GET['classe'] ?? 0)), $f, $t); $x = mb_strtolower(trim($_GET['q'] ?? '')); $cf = $_GET['cls'] ?? '';
    jout(array_values(array_filter($stu, fn($s) => ($x === '' || str_contains(mb_strtolower($s['prenom'] . ' ' . $s['nom'] . ' ' . $s['code_lumetra']), $x)) && ($cf === '' || $s['cls'] === $cf))));
  }
  if ($m === 'POST' && $id && $a === 'note') {
    must_see($pdo, $me, $id); need($b, ['texte']);
    q($pdo, 'INSERT INTO notes_eleves (eleve_id,enseignant_id,texte,recommandation,partage) VALUES (?,?,?,?,?)', [$id, $me, mb_substr(trim($b['texte']), 0, 500), !empty($b['recommandation']) ? 1 : 0, !empty($b['partage']) ? 1 : 0]); log_a('note_ajoutee', "eleve#$id"); jout(['ok' => true], 201);
  }
  if ($m === 'POST' || $m === 'PUT') {
    need($b, ['nom', 'prenom', 'classe_id', 'annee_scolaire']);
    $c = q($pdo, 'SELECT id,etablissement_id,cycle,niveau FROM classes WHERE id=? AND enseignant_id=?', [(int)$b['classe_id'], $me])->fetch(); if (!$c) jout(['error' => 'forbidden'], 403);
    $sx = in_array($b['sexe'] ?? '', ['F', 'M']) ? $b['sexe'] : null;
    if ($m === 'POST') {
      $pdo->beginTransaction();
      q($pdo, 'INSERT INTO eleves (code_lumetra,nom,prenom,date_naissance,sexe) VALUES (?,?,?,?,?)', ['TMP' . uniqid(), trim($b['nom']), trim($b['prenom']), nul($b['date_naissance'] ?? null), $sx]);
      $nid = (int)$pdo->lastInsertId(); q($pdo, 'UPDATE eleves SET code_lumetra=? WHERE id=?', [sprintf('LUM-%05d', $nid), $nid]);
      q($pdo, 'INSERT INTO inscriptions (eleve_id,etablissement_id,classe_id,annee_scolaire,cycle,niveau) VALUES (?,?,?,?,?,?)', [$nid, $c['etablissement_id'], $c['id'], $b['annee_scolaire'], $c['cycle'], $c['niveau']]);
      $pdo->commit(); log_a('eleve_cree_par_enseignant', "eleve#$nid"); jout(['id' => $nid], 201);
    }
    must_see($pdo, $me, $id);
    q($pdo, 'UPDATE eleves SET nom=?,prenom=?,date_naissance=?,sexe=? WHERE id=?', [trim($b['nom']), trim($b['prenom']), nul($b['date_naissance'] ?? null), $sx, $id]);
    q($pdo, 'UPDATE inscriptions SET classe_id=?,annee_scolaire=?,cycle=?,niveau=? WHERE id=(SELECT mx FROM (SELECT MAX(id) mx FROM inscriptions WHERE eleve_id=?) t)', [$c['id'], $b['annee_scolaire'], $c['cycle'], $c['niveau'], $id]);
    log_a('eleve_modifie_par_enseignant', "eleve#$id"); jout(['ok' => true]);
  }
  if ($m === 'DELETE') { must_see($pdo, $me, $id); q($pdo, "UPDATE eleves SET statut='interrompu' WHERE id=?", [$id]); log_a('eleve_archive_par_enseignant', "eleve#$id"); jout(['ok' => true]); }
  break;

// ------------------------------------------------------------ résultats (ajout / correction tracées, jamais supprimés)
case 'evaluations':
  need($b, ['matiere', 'note']); if (!in_array($b['matiere'], array_merge(SKILLS, ['math', 'science'])) || !ctype_digit((string)$b['note']) || (int)$b['note'] > 100) jout(['error' => 'invalid_score'], 422);
  if ($m === 'POST') {
    need($b, ['eleve_id']); must_see($pdo, $me, (int)$b['eleve_id']);
    q($pdo, 'INSERT INTO evaluations (eleve_id,enseignant_id,matiere,note,commentaire) VALUES (?,?,?,?,?)', [(int)$b['eleve_id'], $me, $b['matiere'], (int)$b['note'], nul($b['commentaire'] ?? null)]);
    log_a('resultat_ajoute', 'eleve#' . (int)$b['eleve_id'] . ' ' . $b['matiere'] . '=' . (int)$b['note']); jout(['id' => $pdo->lastInsertId()], 201);
  }
  if ($m === 'PUT') {
    $old = q($pdo, 'SELECT * FROM evaluations WHERE id=? AND enseignant_id=?', [$id, $me])->fetch(); if (!$old) jout(['error' => 'forbidden'], 403);
    q($pdo, 'UPDATE evaluations SET matiere=?,note=?,commentaire=? WHERE id=?', [$b['matiere'], (int)$b['note'], nul($b['commentaire'] ?? null), $id]);
    log_a('resultat_corrige', "eval#$id {$old['note']}→" . (int)$b['note']); jout(['ok' => true]);
  }
  break;

// ------------------------------------------------------------ suivi de progression
case 'progress':
  $y = sel_year(); [$f, $t] = year_range($y); $cl = (int)($_GET['classe'] ?? 0); $el = (int)($_GET['eleve'] ?? 0);
  if ($el) { must_see($pdo, $me, $el); $ids = [$el]; } else $ids = array_column(my_students($pdo, $me, $cl), 'id');
  $q = fn($from, $to) => $ids ? q($pdo, 'SELECT matiere,note,cree_le FROM evaluations WHERE eleve_id IN (' . in_list($ids) . ') AND cree_le BETWEEN ? AND ? ORDER BY cree_le,id', [$from, $to])->fetchAll() : [];
  $rows = $q($f, $t); $mo = [];
  foreach ($rows as $x) $mo[substr($x['cree_le'], 0, 7)][] = (float)$x['note'];
  ksort($mo); $ps = period_skills($rows);
  [$py, $pz] = explode('/', $y); [$pf, $pt] = year_range(($py - 1) . '/' . ($pz - 1)); $prev = $q($pf, $pt);
  jout(['months' => array_keys($mo), 'series' => array_map(fn($l) => rnd(mean($l)), array_values($mo)), 'skills' => $ps,
    'improved' => array_keys(array_filter($ps, fn($v) => $v['delta'] !== null && $v['delta'] >= 5)), 'weak' => array_keys(array_filter($ps, fn($v) => $v['current'] < 60)),
    'avg' => rnd(mean(array_map(fn($x) => (float)$x['note'], $rows))), 'prev_avg' => rnd(mean(array_map(fn($x) => (float)$x['note'], $prev))), 'prev_year' => ($py - 1) . '/' . ($pz - 1)]);

// ------------------------------------------------------------ exercices
case 'exercises':
  $own = function (int $xid) use ($pdo, $me) { $x = q($pdo, 'SELECT x.*,c.nom classe FROM exercices x LEFT JOIN classes c ON c.id=x.classe_id WHERE x.id=? AND x.enseignant_id=?', [$xid, $me])->fetch(); if (!$x) jout(['error' => 'not_found'], 404); return $x; };
  if ($m === 'GET' && !$id) jout(q($pdo, "SELECT x.*,c.nom classe,(SELECT COUNT(*) FROM exercice_eleves e WHERE e.exercice_id=x.id) assignes,(SELECT COUNT(*) FROM exercice_eleves e WHERE e.exercice_id=x.id AND e.statut<>'assigne') rendus,(SELECT COUNT(*) FROM exercice_eleves e WHERE e.exercice_id=x.id AND e.statut='rendu') a_corriger,(SELECT ROUND(AVG(e.note)) FROM exercice_eleves e WHERE e.exercice_id=x.id AND e.note IS NOT NULL) moyenne FROM exercices x LEFT JOIN classes c ON c.id=x.classe_id WHERE x.enseignant_id=? ORDER BY x.id DESC", [$me])->fetchAll());
  if ($m === 'GET') {
    $x = $own($id); $qs = q($pdo, 'SELECT * FROM exercice_questions WHERE exercice_id=? ORDER BY ordre', [$id])->fetchAll();
    $rows = q($pdo, 'SELECT ee.*,el.prenom,el.nom FROM exercice_eleves ee JOIN eleves el ON el.id=ee.eleve_id WHERE ee.exercice_id=? ORDER BY el.nom', [$id])->fetchAll();
    $tot = []; $ok = []; foreach ($rows as $w) if ($w['reponses']) foreach (json_decode($w['reponses'], true) ?: [] as $qid => $v) { $tot[$qid] = ($tot[$qid] ?? 0) + 1; $ok[$qid] = ($ok[$qid] ?? 0) + (int)$v; }
    foreach ($qs as &$qq) { $qq['choix'] = $qq['choix'] ? json_decode($qq['choix'], true) : []; $qq['pct'] = isset($tot[$qq['id']]) ? rnd(100 * $ok[$qq['id']] / $tot[$qq['id']], 0) : null; } unset($qq);
    $done = array_filter($rows, fn($w) => $w['statut'] !== 'assigne'); $tm = array_filter(array_column($done, 'temps_sec'), fn($v) => $v !== null);
    jout(['exercise' => $x, 'questions' => $qs, 'rows' => array_map(function ($w) { unset($w['reponses']); return $w; }, $rows), 'completed' => count($done), 'not_completed' => count($rows) - count($done), 'avg_time' => rnd(mean(array_map('intval', $tm)), 0)]);
  }
  if ($m === 'POST' && $id && $a === 'assign') {
    $x = $own($id); $c = $b['cible'] ?? 'classe'; $ids = [];
    if ($c === 'classe') { $cid = (int)($b['classe_id'] ?? $x['classe_id']); $ids = array_column(my_students($pdo, $me, $cid), 'id'); if (!$ids) jout(['error' => 'forbidden'], 403); }
    else foreach ((array)($b['eleve_ids'] ?? []) as $e) { must_see($pdo, $me, (int)$e); $ids[] = (int)$e; }
    if (!$ids) jout(['error' => 'required'], 422);
    foreach ($ids as $e) q($pdo, 'INSERT IGNORE INTO exercice_eleves (exercice_id,eleve_id) VALUES (?,?)', [$id, $e]);
    q($pdo, "UPDATE exercices SET statut='publie' WHERE id=?", [$id]); log_a('exercice_assigne', "ex#$id → " . count($ids)); jout(['assigned' => count($ids)]);
  }
  if ($m === 'POST' && $id && $a === 'grade') {
    $x = $own($id); need($b, ['eleve_id', 'note']); if (!ctype_digit((string)$b['note']) || (int)$b['note'] > 100) jout(['error' => 'invalid_score'], 422);
    $w = q($pdo, 'SELECT * FROM exercice_eleves WHERE exercice_id=? AND eleve_id=?', [$id, (int)$b['eleve_id']])->fetch(); if (!$w) jout(['error' => 'not_found'], 404);
    q($pdo, "UPDATE exercice_eleves SET statut='corrige', note=?, commentaire=?, rendu_le=COALESCE(rendu_le,NOW()) WHERE exercice_id=? AND eleve_id=?", [(int)$b['note'], nul($b['commentaire'] ?? null), $id, (int)$b['eleve_id']]);
    q($pdo, 'INSERT INTO evaluations (eleve_id,enseignant_id,matiere,note,commentaire) VALUES (?,?,?,?,?)', [(int)$b['eleve_id'], $me, $x['competence'], (int)$b['note'], 'Exercise: ' . $x['titre']]);
    log_a('exercice_corrige', "ex#$id eleve#" . (int)$b['eleve_id']); jout(['ok' => true]);
  }
  if ($m === 'POST' && $id && $a === 'status') { $own($id); q($pdo, 'UPDATE exercices SET statut=? WHERE id=?', [($b['statut'] ?? '') === 'publie' ? 'publie' : 'brouillon', $id]); jout(['ok' => true]); }
  if ($m === 'DELETE') {
    $own($id); if ((int)q($pdo, "SELECT COUNT(*) FROM exercice_eleves WHERE exercice_id=? AND statut<>'assigne'", [$id])->fetchColumn() > 0) jout(['error' => 'in_use'], 409);
    q($pdo, 'DELETE FROM exercices WHERE id=?', [$id]); log_a('exercice_supprime', "ex#$id"); jout(['ok' => true]);
  }
  if ($m === 'POST' || $m === 'PUT') {   // création / modification
    need($b, ['titre', 'competence', 'type']); $types = ['mcq', 'tf', 'fill', 'matching', 'writing', 'reading', 'listening'];
    if (!in_array($b['competence'], SKILLS) || !in_array($b['type'], $types)) jout(['error' => 'required'], 422);
    $cid = nul($b['classe_id'] ?? null); $c = null;
    if ($cid) { $c = q($pdo, 'SELECT cycle,niveau FROM classes WHERE id=? AND enseignant_id=?', [(int)$cid, $me])->fetch(); if (!$c) jout(['error' => 'forbidden'], 403); }
    $df = in_array($b['difficulte'] ?? '', ['easy', 'medium', 'hard']) ? $b['difficulte'] : 'medium'; $st = ($b['statut'] ?? '') === 'publie' ? 'publie' : 'brouillon';
    if ($m === 'POST') { q($pdo, 'INSERT INTO exercices (enseignant_id,competence,cycle,niveau,classe_id,titre,consignes,type,difficulte,date_limite,statut) VALUES (?,?,?,?,?,?,?,?,?,?,?)', [$me, $b['competence'], $c['cycle'] ?? null, $c['niveau'] ?? null, $cid, trim($b['titre']), nul($b['consignes'] ?? null), $b['type'], $df, nul($b['date_limite'] ?? null), $st]); $xid = (int)$pdo->lastInsertId(); }
    else {
      $own($id); $xid = $id;
      if ((int)q($pdo, "SELECT COUNT(*) FROM exercice_eleves WHERE exercice_id=? AND statut<>'assigne'", [$id])->fetchColumn() > 0) jout(['error' => 'in_use'], 409);
      q($pdo, 'UPDATE exercices SET competence=?,cycle=?,niveau=?,classe_id=?,titre=?,consignes=?,type=?,difficulte=?,date_limite=?,statut=? WHERE id=?', [$b['competence'], $c['cycle'] ?? null, $c['niveau'] ?? null, $cid, trim($b['titre']), nul($b['consignes'] ?? null), $b['type'], $df, nul($b['date_limite'] ?? null), $st, $id]);
      q($pdo, 'DELETE FROM exercice_questions WHERE exercice_id=?', [$id]);
    }
    foreach (array_values((array)($b['questions'] ?? [])) as $i => $qq) if (trim($qq['enonce'] ?? '') !== '')
      q($pdo, 'INSERT INTO exercice_questions (exercice_id,ordre,enonce,choix,reponse,points) VALUES (?,?,?,?,?,?)', [$xid, $i + 1, trim($qq['enonce']), !empty($qq['choix']) ? json_encode(array_values((array)$qq['choix']), JSON_UNESCAPED_UNICODE) : null, nul($qq['reponse'] ?? null), max(1, (int)($qq['points'] ?? 1))]);
    log_a($m === 'POST' ? 'exercice_cree' : 'exercice_modifie', trim($b['titre'])); jout(['id' => $xid], 201);
  }
  break;

// ------------------------------------------------------------ IA : détection, classification, recommandations, validation, impact
case 'ai':
  [$f, $t] = year_range(sel_year()); $cls = my_classes($pdo, $me); $stu = enrich($pdo, my_students($pdo, $me), $f, $t); $ids = array_column($stu, 'id');
  if ($m === 'GET') {
    $sg = $ids ? q($pdo, 'SELECT s.*,el.prenom,el.nom FROM suggestions_ia s JOIN eleves el ON el.id=s.eleve_id WHERE s.eleve_id IN (' . in_list($ids) . ") ORDER BY FIELD(s.statut,'en_attente','acceptee','modifiee','refusee'), s.id DESC LIMIT 80")->fetchAll() : [];
    $imp = []; foreach ($sg as $s) if (in_array($s['statut'], ['acceptee', 'modifiee']) && $s['revu_le']) $imp[] = ['id' => $s['id'], 'student' => $s['prenom'] . ' ' . $s['nom'], 'skill' => $s['type'], 'titre' => $s['titre'], 'revu_le' => $s['revu_le']] + impact_for($pdo, $s);
    jout(['insights' => insights($stu, $cls), 'students' => array_map(fn($s) => ['id' => $s['id'], 'name' => $s['prenom'] . ' ' . $s['nom'], 'classe' => $s['classe'], 'avg' => $s['avg'], 'delta' => $s['delta'], 'low5' => $s['low5'], 'n' => $s['n'], 'auto' => $s['auto'], 'cls' => $s['cls'], 'override' => $s['override']], $stu), 'suggestions' => $sg, 'impact' => $imp]);
  }
  if ($a === 'classify') {
    need($b, ['eleve_id', 'etiquette']); must_see($pdo, $me, (int)$b['eleve_id']); if (!in_array($b['etiquette'], ['excellent_progress', 'good_progress', 'needs_support', 'individual_followup'])) jout(['error' => 'required'], 422);
    q($pdo, 'INSERT INTO ia_classements (eleve_id,enseignant_id,etiquette,motif) VALUES (?,?,?,?)', [(int)$b['eleve_id'], $me, $b['etiquette'], nul($b['motif'] ?? null)]); log_a('classement_modifie', 'eleve#' . (int)$b['eleve_id']); jout(['ok' => true]);
  }
  if ($a === 'generate') {   // moteur de règles : s'appuie sur les résultats réels (un modèle d'IA peut être branché ici)
    $n = 0;
    foreach ($stu as $s) {
      if ($n >= 12) break; $sk = array_filter($s['skills'], fn($v, $k) => isset(TPL[$k]), ARRAY_FILTER_USE_BOTH); if (!$sk) continue; asort($sk); $w = array_key_first($sk);
      if (in_array($s['cls'], ['needs_support', 'individual_followup']) && $sk[$w] < 65) $tp = TPL[$w][0]; elseif ($s['cls'] === 'excellent_progress') { $tp = ADV[$w] ?? null; $w = array_key_last($sk); $tp = ADV[$w]; } else continue;
      if (q($pdo, "SELECT 1 FROM suggestions_ia WHERE eleve_id=? AND type=? AND statut='en_attente'", [$s['id'], $w])->fetch()) continue;
      q($pdo, 'INSERT INTO suggestions_ia (eleve_id,type,titre,description,statut) VALUES (?,?,?,?,?)', [$s['id'], $w, $tp[0] ?? $tp, $tp[1] ?? '', 'en_attente']); $n++;
    }
    log_a('suggestions_generees', "$n"); jout(['created' => $n]);
  }
  $sg = q($pdo, 'SELECT * FROM suggestions_ia WHERE id=?', [$id])->fetch(); if (!$sg) jout(['error' => 'not_found'], 404); must_see($pdo, $me, (int)$sg['eleve_id']);
  if ($sg['statut'] !== 'en_attente') jout(['error' => 'in_use'], 409);
  if ($a === 'approve' || $a === 'modify') {
    $titre = $a === 'modify' ? trim($b['titre'] ?? '') : $sg['titre']; $desc = $a === 'modify' ? trim($b['description'] ?? '') : (string)$sg['description']; if ($titre === '') jout(['error' => 'required'], 422);
    $xid = new_remedial($pdo, $me, $sg, $titre, $desc);
    q($pdo, 'UPDATE suggestions_ia SET statut=?,titre=?,description=?,enseignant_id=?,revu_le=NOW(),exercice_id=? WHERE id=?', [$a === 'modify' ? 'modifiee' : 'acceptee', $titre, $desc, $me, $xid, $id]);
    log_a("suggestion_$a", "sugg#$id"); jout(['exercise_id' => $xid]);
  }
  if ($a === 'reject') { q($pdo, "UPDATE suggestions_ia SET statut='refusee',enseignant_id=?,revu_le=NOW(),note_enseignant=? WHERE id=?", [$me, nul($b['note'] ?? null), $id]); log_a('suggestion_reject', "sugg#$id"); jout(['ok' => true]); }
  if ($a === 'renew') {   // demander une nouvelle suggestion : on écarte l'ancienne et on propose le modèle suivant
    $k = (int)q($pdo, 'SELECT COUNT(*) FROM suggestions_ia WHERE eleve_id=? AND type=?', [$sg['eleve_id'], $sg['type']])->fetchColumn(); $tp = TPL[$sg['type']][$k % 3] ?? TPL['grammar'][0];
    q($pdo, "UPDATE suggestions_ia SET statut='refusee',enseignant_id=?,revu_le=NOW(),note_enseignant='new suggestion requested' WHERE id=?", [$me, $id]);
    q($pdo, "INSERT INTO suggestions_ia (eleve_id,type,titre,description,statut) VALUES (?,?,?,?, 'en_attente')", [$sg['eleve_id'], $sg['type'], $tp[0], $tp[1]]); log_a('suggestion_renew', "sugg#$id"); jout(['ok' => true]);
  }
  break;

// ------------------------------------------------------------ rapports
case 'cards':
  if ($m === 'POST' && $id) {
    must_see($pdo, $me, $id);
    if ($a === 'regen') { qr_token($pdo, $id, true); log_a('qr_regenere', "eleve#$id"); jout(['ok' => true]); }
    if ($a === 'photo') { $f = photo_upload($pdo, $id); if (!$f) jout(['error' => 'required'], 422); log_a('photo_eleve', "eleve#$id"); jout(['photo' => $f]); }
  }
  $ids = array_column(my_students($pdo, $me, (int)($_GET['classe'] ?? 0), (int)($_GET['eleve'] ?? 0)), 'id');
  log_a('cartes_consultees', count($ids) . ' cartes'); jout(card_data($pdo, $ids));

case 'scan':   // le QR (jeton) ou le code élève ouvre le profil, mais SEULEMENT pour un élève de ses classes
  if ((int)q($pdo, "SELECT COUNT(*) FROM audit_log WHERE utilisateur_id=? AND action='qr_scan_refuse' AND cree_le > DATE_SUB(NOW(), INTERVAL 10 MINUTE)", [$me])->fetchColumn() >= 15) jout(['error' => 'locked'], 429);
  $tk = trim($_GET['t'] ?? ''); $cd = strtoupper(trim($_GET['code'] ?? '')); $found = 0;
  if ($tk !== '' && preg_match('/^[a-f0-9]{24}$/', $tk)) $found = (int)q($pdo, 'SELECT id FROM eleves WHERE qr_token=?', [$tk])->fetchColumn();
  elseif ($cd !== '') $found = (int)q($pdo, 'SELECT id FROM eleves WHERE code_lumetra=?', [$cd])->fetchColumn();
  else jout(['error' => 'required'], 422);
  if (!$found) { log_a('qr_scan', 'inconnu', 'echec'); jout(['error' => 'scan_unknown'], 404); }
  if (!my_students($pdo, $me, 0, $found)) { log_a('qr_scan_refuse', "eleve#$found", 'echec'); jout(['error' => 'scan_denied'], 403); }
  log_a('qr_scan', "eleve#$found"); jout(['id' => $found]);

case 'reports':
  if ($a === 'saved') { $x = q($pdo, 'SELECT * FROM rapports_eleves WHERE id=? AND enseignant_id=?', [$id, $me])->fetch(); if (!$x) jout(['error' => 'not_found'], 404); must_see($pdo, $me, (int)$x['eleve_id']); jout(json_decode($x['contenu'], true)); }
  $type = $_GET['type'] ?? 'class'; if (!in_array($type, ['student', 'class', 'subject', 'progress', 'skills', 'intervention'])) jout(['error' => 'required'], 422);
  $rep = build_report($pdo, $me, $type, array_merge($_GET, $b));
  if ($m === 'POST' && $a === 'save') {
    $eid = (int)($b['eleve'] ?? 0); must_see($pdo, $me, $eid); if ($type !== 'student') jout(['error' => 'forbidden'], 403);
    q($pdo, 'INSERT INTO rapports_eleves (eleve_id,enseignant_id,type,titre,contenu) VALUES (?,?,?,?,?)', [$eid, $me, $type, trim($b['titre'] ?? 'Student report') . ' – ' . date('Y-m-d'), json_encode($rep, JSON_UNESCAPED_UNICODE)]); log_a('rapport_enregistre', "eleve#$eid"); jout(['ok' => true], 201);
  }
  if (($_GET['format'] ?? '') === 'csv') { log_a('export_rapport_prof', $type); csv_multi("report_$type", $rep['tables']); }
  jout($rep);

// ------------------------------------------------------------ notifications (calculées à partir des données + messages de l'administration)
case 'notifications':
  $pf = prefs($pdo, $me); $read = array_flip(q($pdo, 'SELECT cle FROM enseignant_notif_lues WHERE enseignant_id=?', [$me])->fetchAll(PDO::FETCH_COLUMN)); $items = [];
  $ids = array_column(my_students($pdo, $me), 'id'); $in = in_list($ids);
  if ($m === 'POST' && $a === 'read') { q($pdo, 'INSERT IGNORE INTO enseignant_notif_lues VALUES (?,?)', [$me, substr($b['key'] ?? '', 0, 60)]); if (str_starts_with($b['key'] ?? '', 'adm:')) q($pdo, 'UPDATE notification_destinataires SET lu_le=NOW() WHERE notification_id=? AND utilisateur_id=? AND lu_le IS NULL', [(int)substr($b['key'], 4), $me]); jout(['ok' => true]); }
  if ($pf['notif_exercice']) foreach (q($pdo, "SELECT ee.exercice_id,ee.eleve_id,CONCAT(el.prenom,' ',el.nom) a,x.titre b,ee.rendu_le dt FROM exercice_eleves ee JOIN exercices x ON x.id=ee.exercice_id JOIN eleves el ON el.id=ee.eleve_id WHERE x.enseignant_id=? AND ee.rendu_le IS NOT NULL ORDER BY ee.rendu_le DESC LIMIT 8", [$me])->fetchAll() as $x) $items[] = ['key' => "sub:{$x['exercice_id']}:{$x['eleve_id']}", 'kind' => 'submission', 'a' => $x['a'], 'b' => $x['b'], 'dt' => $x['dt'], 'link' => "#/exercises/{$x['exercice_id']}"];
  if ($pf['notif_retard']) foreach (q($pdo, "SELECT x.id,x.titre,x.date_limite,COUNT(*) n FROM exercices x JOIN exercice_eleves ee ON ee.exercice_id=x.id WHERE x.enseignant_id=? AND x.date_limite<CURDATE() AND ee.statut='assigne' GROUP BY x.id", [$me])->fetchAll() as $x) $items[] = ['key' => "late:{$x['id']}", 'kind' => 'late', 'n' => $x['n'], 'b' => $x['titre'], 'dt' => $x['date_limite'] . ' 23:59:00', 'link' => "#/exercises/{$x['id']}"];
  if ($pf['notif_resultats'] && $ids) foreach (q($pdo, "SELECT ev.id,CONCAT(el.prenom,' ',el.nom) a,CONCAT(ev.matiere,': ',ev.note) b,ev.cree_le dt,ev.eleve_id FROM evaluations ev JOIN eleves el ON el.id=ev.eleve_id WHERE ev.eleve_id IN ($in) ORDER BY ev.cree_le DESC LIMIT 6")->fetchAll() as $x) $items[] = ['key' => "res:{$x['id']}", 'kind' => 'result', 'a' => $x['a'], 'b' => $x['b'], 'dt' => $x['dt'], 'link' => "#/students/{$x['eleve_id']}"];
  if ($pf['notif_ia'] && $ids) { $n = (int)q($pdo, "SELECT COUNT(*) FROM suggestions_ia WHERE statut='en_attente' AND eleve_id IN ($in)")->fetchColumn(); if ($n) $items[] = ['key' => "ai:$n", 'kind' => 'ai', 'n' => $n, 'dt' => date('Y-m-d H:i:s'), 'link' => '#/ai']; }
  if ($pf['notif_rapports']) {
    foreach (q($pdo, "SELECT id,titre,cree_le dt,eleve_id FROM rapports_eleves WHERE enseignant_id=? ORDER BY id DESC LIMIT 4", [$me])->fetchAll() as $x) $items[] = ['key' => "rep:{$x['id']}", 'kind' => 'report', 'b' => $x['titre'], 'dt' => $x['dt'], 'link' => "#/students/{$x['eleve_id']}"];
    if ($ids) foreach (q($pdo, "SELECT n.id,CONCAT(el.prenom,' ',el.nom) a,u.nom b,n.cree_le dt,n.eleve_id FROM notes_eleves n JOIN eleves el ON el.id=n.eleve_id JOIN utilisateurs u ON u.id=n.enseignant_id WHERE n.eleve_id IN ($in) AND n.enseignant_id<>? ORDER BY n.id DESC LIMIT 4", [$me])->fetchAll() as $x) $items[] = ['key' => "file:{$x['id']}", 'kind' => 'file', 'a' => $x['a'], 'b' => $x['b'], 'dt' => $x['dt'], 'link' => "#/students/{$x['eleve_id']}"];
  }
  foreach (q($pdo, "SELECT n.id,n.titre,n.message,n.envoyee_le dt,d.lu_le FROM notification_destinataires d JOIN notifications n ON n.id=d.notification_id WHERE d.utilisateur_id=? AND n.statut='envoyee' ORDER BY n.id DESC LIMIT 6", [$me])->fetchAll() as $x) $items[] = ['key' => "adm:{$x['id']}", 'kind' => 'admin', 'b' => $x['titre'], 'msg' => $x['message'], 'dt' => $x['dt'], 'link' => '', 'admin_read' => $x['lu_le'] !== null];
  foreach ($items as &$it) $it['read'] = isset($read[$it['key']]) || !empty($it['admin_read']); unset($it);
  if ($m === 'POST' && $a === 'readall') { foreach ($items as $it) q($pdo, 'INSERT IGNORE INTO enseignant_notif_lues VALUES (?,?)', [$me, $it['key']]); q($pdo, 'UPDATE notification_destinataires SET lu_le=NOW() WHERE utilisateur_id=? AND lu_le IS NULL', [$me]); jout(['ok' => true]); }
  usort($items, fn($x, $y) => strcmp($y['dt'], $x['dt'])); jout(['items' => $items, 'unread' => count(array_filter($items, fn($i) => !$i['read']))]);

// ------------------------------------------------------------ profil & paramètres
case 'settings':
  if ($m === 'GET') jout(['profile' => q($pdo, 'SELECT u.nom,u.email,u.specialite,u.derniere_connexion,e.nom AS ecole FROM utilisateurs u LEFT JOIN etablissements e ON e.id=u.etablissement_id WHERE u.id=?', [$me])->fetch(), 'prefs' => prefs($pdo, $me),
    'classes' => my_classes($pdo, $me), 'subjects' => q($pdo, 'SELECT m.* FROM matieres m JOIN enseignant_matieres em ON em.matiere_id=m.id WHERE em.enseignant_id=?', [$me])->fetchAll()]);
  if ($m === 'PUT') {
    need($b, ['nom']); q($pdo, 'UPDATE utilisateurs SET nom=?, specialite=? WHERE id=?', [trim($b['nom']), nul($b['specialite'] ?? null), $me]); $_SESSION['u']['nom'] = trim($b['nom']);
    prefs($pdo, $me); foreach (['notif_exercice', 'notif_retard', 'notif_resultats', 'notif_ia', 'notif_rapports'] as $k) q($pdo, "UPDATE enseignant_prefs SET $k=? WHERE enseignant_id=?", [!empty($b[$k]) ? 1 : 0, $me]);
    log_a('profil_modifie'); jout(['ok' => true]);
  }
  if ($m === 'POST' && $a === 'password') {
    need($b, ['old', 'new']); if (!password_verify($b['old'], q($pdo, 'SELECT mot_de_passe FROM utilisateurs WHERE id=?', [$me])->fetchColumn())) jout(['error' => 'invalid_login'], 401);
    if (strlen($b['new']) < (int)param('password_min', 6)) jout(['error' => 'pwd_short'], 422);
    q($pdo, 'UPDATE utilisateurs SET mot_de_passe=? WHERE id=?', [password_hash($b['new'], PASSWORD_DEFAULT), $me]); log_a('mot_de_passe_change'); jout(['ok' => true]);
  }
  break;
}
jout(['error' => 'not_found'], 404);
