/* Traductions Lumetra Admin : [anglais, français, arabe] — anglais par défaut */
const I = {
// général
app:['Lumetra Admin','Lumetra Admin','لوميترا – الإدارة'],
loading:['Loading…','Chargement…','جارٍ التحميل…'], all:['All','Tous','الكل'], no_data:['Nothing here yet','Rien pour le moment','لا توجد بيانات بعد'],
save:['Save','Enregistrer','حفظ'], cancel:['Cancel','Annuler','إلغاء'], edit:['Edit','Modifier','تعديل'], view:['View','Voir','عرض'], delete:['Delete','Supprimer','حذف'],
saved:['Saved','Enregistré','تم الحفظ'], confirm:['Confirm this action?','Confirmer cette action ?','تأكيد هذا الإجراء؟'], yes:['Yes','Oui','نعم'], no:['No','Non','لا'],
search:['Search','Rechercher','بحث'], search_all:['Search a student, teacher or school…','Rechercher un élève, un enseignant ou une école…','ابحث عن تلميذ أو أستاذ أو مدرسة…'],
print:['Print / PDF','Imprimer / PDF','طباعة / PDF'], export_csv:['Export Excel (CSV)','Exporter Excel (CSV)','تصدير Excel (CSV)'],
never:['Never','Jamais','أبدًا'], current:['Current','Courante','الحالية'], date:['Date','Date','التاريخ'], created:['Created','Créé le','تاريخ الإنشاء'], joined:['Joined','Inscrit le','تاريخ الانضمام'],
suspend:['Suspend','Suspendre','تعليق'], activate:['Activate','Activer','تفعيل'], disable:['Disable','Désactiver','تعطيل'], enable:['Enable','Activer','تفعيل'], approve:['Approve','Valider','قبول'], reset_pwd:['Reset password','Réinitialiser le mot de passe','إعادة تعيين كلمة المرور'],
main_menu:['MAIN MENU','MENU PRINCIPAL','القائمة الرئيسية'], logout:['Log out','Se déconnecter','تسجيل الخروج'], change_password:['Change password','Changer le mot de passe','تغيير كلمة المرور'],
current_password:['Current password','Mot de passe actuel','كلمة المرور الحالية'], new_password:['New password','Nouveau mot de passe','كلمة المرور الجديدة'],
// connexion
login_sub:['Sign in to your account','Connectez-vous à votre compte','سجّل الدخول إلى حسابك'], email:['Email address','Adresse e-mail','البريد الإلكتروني'], password:['Password','Mot de passe','كلمة المرور'],
sign_in:['Sign in','Se connecter','تسجيل الدخول'], invalid_login:['Incorrect email or password','Email ou mot de passe incorrect','البريد أو كلمة المرور غير صحيحة'],
locked:['Too many attempts. Try again in 15 minutes.','Trop de tentatives. Réessayez dans 15 minutes.','محاولات كثيرة. أعد المحاولة بعد 15 دقيقة.'],
pending:['Your account is awaiting approval by your school administrator','Votre compte est en attente de validation par l\'administrateur','حسابك في انتظار موافقة مسؤول المؤسسة'],
forbidden_role:['This space is reserved to administrators','Cet espace est réservé aux administrateurs','هذه المساحة مخصصة للمسؤولين'],
// erreurs
unauthenticated:['Session expired, please sign in again','Session expirée, reconnectez-vous','انتهت الجلسة، أعد تسجيل الدخول'], forbidden:['Access denied','Accès refusé','الوصول مرفوض'],
required:['Please fill in the required fields','Veuillez remplir les champs obligatoires','يرجى ملء الحقول الإلزامية'], exists:['Already exists','Existe déjà','موجود مسبقًا'],
server:['Server error','Erreur du serveur','خطأ في الخادم'], csrf:['Security token invalid, reload the page','Jeton de sécurité invalide, rechargez la page','رمز الأمان غير صالح، أعد تحميل الصفحة'],
not_found:['Not found','Introuvable','غير موجود'], pwd_short:['Password too short','Mot de passe trop court','كلمة المرور قصيرة جدًا'],
in_use:['Cannot delete: it contains students','Suppression impossible : contient des élèves','لا يمكن الحذف: تحتوي على تلاميذ'], bad_file:['File type or size not allowed','Type ou taille de fichier non autorisé','نوع الملف أو حجمه غير مسموح'],
// menu
n_dashboard:['Dashboard','Tableau de bord','لوحة التحكم'], n_schools:['Schools','Établissements','المؤسسات'], n_users:['Users','Utilisateurs','المستخدمون'], n_students:['Students','Élèves','التلاميذ'],
n_teachers:['Teachers','Enseignants','الأساتذة'], n_structure:['Academic Structure','Structure académique','الهيكل التعليمي'], n_subjects:['Subjects & Curriculum','Matières & programmes','المواد والمناهج'],
n_ai:['AI Management','Gestion de l\'IA','إدارة الذكاء الاصطناعي'], n_reports:['Analytics & Reports','Rapports & statistiques','التقارير والإحصائيات'], n_notifications:['Notifications','Notifications','الإشعارات'],
n_settings:['Settings & Security','Paramètres & sécurité','الإعدادات والأمان'], n_audit:['Audit Logs','Journal d\'audit','سجل العمليات'],
// tableau de bord
total_schools:['Total Schools','Total établissements','عدد المدارس'], total_students:['Total Students','Total élèves','عدد التلاميذ'], total_teachers:['Total Teachers','Total enseignants','عدد الأساتذة'],
exercises_done:['Exercises Completed','Exercices réalisés','التمارين المنجزة'], analytics:['Platform Analytics','Statistiques de la plateforme','إحصائيات المنصة'],
new_students:['New students','Nouveaux élèves','تلاميذ جدد'], new_teachers:['New teachers','Nouveaux enseignants','أساتذة جدد'], new_schools:['New schools','Nouveaux établissements','مدارس جديدة'],
recent_activity:['Recent Activities','Activités récentes','آخر النشاطات'], quick_actions:['Quick Actions','Actions rapides','إجراءات سريعة'],
add_school:['Add New School','Ajouter un établissement','إضافة مدرسة جديدة'], add_student:['Add Student','Ajouter un élève','إضافة تلميذ'], add_teacher:['Add Teacher','Ajouter un enseignant','إضافة أستاذ'],
create_year:['Create Academic Year','Créer une année scolaire','إنشاء سنة دراسية'], add_subject:['Add Subject','Ajouter une matière','إضافة مادة'], add_user:['Add user','Ajouter un utilisateur','إضافة مستخدم'],
add_class:['Add class','Ajouter une classe','إضافة قسم'], add_level:['Add level','Ajouter un niveau','إضافة مستوى'], add_lesson:['Add lesson / content','Ajouter une leçon / un contenu','إضافة درس / محتوى'],
no_alerts:['No alerts','Aucune alerte','لا توجد تنبيهات'], pending_teachers:['teacher account(s) awaiting approval','compte(s) enseignant à valider','حساب أستاذ بانتظار الموافقة'],
pending_transfers:['pending transfer(s)','transfert(s) en attente','تحويل قيد الانتظار'], failed_logins:['failed login(s) in 24h','connexion(s) échouée(s) en 24 h','محاولة دخول فاشلة خلال 24 ساعة'],
// champs
name:['Name','Nom','الاسم'], first_name:['First name','Prénom','الاسم'], last_name:['Last name','Nom','اللقب'], full_name:['Full name','Nom complet','الاسم الكامل'], code:['Code','Code','الرمز'],
role:['Role','Rôle','الدور'], status:['Status','Statut','الحالة'], school:['School','Établissement','المؤسسة'], wilaya:['Wilaya','Wilaya','الولاية'], commune:['Commune','Commune','البلدية'],
school_name:['School name','Nom de l\'établissement','اسم المؤسسة'], school_id:['School ID','Code établissement','رمز المؤسسة'], school_type:['School type','Type d\'établissement','طور المؤسسة'], ownership:['Ownership','Statut juridique','طبيعة المؤسسة'],
cycle:['Cycle','Cycle','الطور'], level:['Level','Niveau','المستوى'], levels:['Levels','Niveaux','المستويات'], class:['Class','Classe','القسم'], classes:['Classes','Classes','الأقسام'], class_name:['Class name','Nom de la classe','اسم القسم'],
year:['School year','Année scolaire','السنة الدراسية'], teacher:['Teacher','Enseignant','الأستاذ'], student:['Student','Élève','التلميذ'], subject:['Subject','Matière','المادة'], subjects:['Subjects','Matières','المواد'],
title:['Title','Titre','العنوان'], type:['Type','Type','النوع'], message:['Message','Message','الرسالة'], target:['Target','Cible','الفئة المستهدفة'], schedule:['Schedule (optional)','Planifier (optionnel)','جدولة (اختياري)'],
birth_date:['Date of birth','Date de naissance','تاريخ الميلاد'], sex:['Sex','Sexe','الجنس'], sex_f:['Female','Féminin','أنثى'], sex_m:['Male','Masculin','ذكر'],
nb_students:['Students','Élèves','التلاميذ'], nb_teachers:['Teachers','Enseignants','الأساتذة'], last_login:['Last login','Dernière connexion','آخر دخول'], specialty:['Specialty','Spécialité','التخصص'],
assigned_subjects:['Subjects taught','Matières enseignées','المواد المدرَّسة'], evaluations:['Evaluations','Évaluations','التقييمات'], score:['Score','Note','العلامة'], avg_score:['Average score','Moyenne','المعدل'],
objectives:['Objectives & skills','Objectifs & compétences','الأهداف والمهارات'], file:['Attachment (pdf, docx, pptx, image, mp3, mp4)','Pièce jointe (pdf, docx, pptx, image, mp3, mp4)','مرفق (pdf, docx, pptx, صورة, mp3, mp4)'],
name_en:['Name (English)','Nom (anglais)','الاسم (إنجليزية)'], name_fr:['Name (French)','Nom (français)','الاسم (فرنسية)'], name_ar:['Name (Arabic)','Nom (arabe)','الاسم (عربية)'],
order:['Order','Ordre','الترتيب'], start_date:['Start date','Date de début','تاريخ البداية'], end_date:['End date','Date de fin','تاريخ النهاية'],
action:['Action','Action','الإجراء'], object:['Object','Objet','الكائن'], result:['Result','Résultat','النتيجة'], user:['User','Utilisateur','المستخدم'], ip:['IP','IP','عنوان IP'], failed:['Failed','Échec','فشل'],
// valeurs
actif:['Active','Actif','نشط'], inactif:['Suspended','Suspendu','معلّق'], suspendu:['Suspended','Suspendu','موقوف'], en_attente:['Pending','En attente','قيد الانتظار'], desactive:['Disabled','Désactivé','معطّل'],
archive:['Archived','Archivé','مؤرشف'], transfere:['Transferred','Transféré','محوَّل'], interrompu:['Archived','Archivé','مؤرشف'], termine:['Completed','Terminé','منتهٍ'], en_cours:['In progress','En cours','جارٍ'],
envoyee:['Sent','Envoyée','مرسل'], planifiee:['Scheduled','Planifiée','مجدول'], public:['Public','Public','عمومية'], prive:['Private','Privé','خاصة'], soutien:['Support centre','Centre de soutien','مركز دعم'],
primaire:['Primary','Primaire','ابتدائي'], moyen:['Middle','Moyen','متوسط'], secondaire:['Secondary','Secondaire','ثانوي'],
super_admin:['Super Admin','Super admin','المسؤول العام'], admin:['School Admin','Admin d\'école','مسؤول المؤسسة'], direction:['Management','Direction','إدارة'], enseignant:['Teacher','Enseignant','أستاذ'], eleve:['Student','Élève','تلميذ'],
lesson:['Lesson','Leçon','درس'], grammar:['Grammar','Grammaire','القواعد'], vocabulary:['Vocabulary','Vocabulaire','المفردات'], exercise:['Exercise','Exercice','تمرين'], resource:['Resource','Ressource','مورد'],
reading:['Reading','Lecture','القراءة'], listening:['Listening','Écoute','الاستماع'], math:['Mathematics','Mathématiques','الرياضيات'], science:['Science','Sciences','العلوم'],
t_tous:['Everyone','Tous les utilisateurs','الجميع'], t_enseignants:['All teachers','Tous les enseignants','كل الأساتذة'], t_eleves:['All students','Tous les élèves','كل التلاميذ'], t_ecole:['A school','Un établissement','مؤسسة محددة'], t_classe:['A class','Une classe','قسم محدد'],
// écoles / élèves / enseignants
general_info:['General information','Informations générales','المعلومات العامة'], perf_stats:['Performance statistics','Statistiques de performance','إحصائيات الأداء'], activity_log:['Activity log','Journal d\'activité','سجل النشاطات'],
personal_info:['Personal information','Informations personnelles','المعلومات الشخصية'], academic_info:['Academic information','Informations scolaires','المعلومات الدراسية'], school_history:['School history','Historique des établissements','تاريخ المؤسسات'],
academic_history:['Academic history','Historique des résultats','النتائج السابقة'], subject_perf:['Performance by subject','Performance par matière','الأداء في كل مادة'], skills_dev:['Skills development','Évolution des compétences','تطور المهارات'],
difficulties:['Learning difficulties','Difficultés d\'apprentissage','الصعوبات التعليمية'], no_difficulty:['No difficulty detected','Aucune difficulté détectée','لا توجد صعوبات'], exercises_history:['Exercises history','Historique des exercices','التمارين السابقة'],
teacher_feedback:['Teacher feedback','Remarques des enseignants','ملاحظات الأساتذة'], privacy_note:['Personal data access is restricted by role and every consultation is logged.','L\'accès aux données personnelles est limité selon le rôle et chaque consultation est journalisée.','الاطلاع على البيانات الشخصية مقيّد بالصلاحيات وكل اطلاع يُسجَّل.'],
temp_pwd:['Temporary password','Mot de passe temporaire','كلمة مرور مؤقتة'], temp_pwd_note:['Give it to the user now: it is shown only once.','Transmettez-le à l\'utilisateur maintenant : il n\'est affiché qu\'une fois.','سلّمها للمستخدم الآن: تظهر مرة واحدة فقط.'],
// structure & programmes
academic_years:['Academic years','Années scolaires','السنوات الدراسية'], set_current:['Set as current','Définir comme courante','تعيين كحالية'], promote:['Promote students','Passage au niveau supérieur','الانتقال إلى المستوى الأعلى'],
promote_desc:['Moves every student of the chosen year to the next level (P5→M1, M4→S1, S3→completed).','Fait passer chaque élève de l\'année choisie au niveau suivant (P5→M1, M4→S1, S3→terminé).','ينقل كل تلميذ في السنة المختارة إلى المستوى التالي (P5→M1، M4→S1، S3→منتهٍ).'],
from_year:['From year','De l\'année','من السنة'], to_year:['To year','Vers l\'année','إلى السنة'], promoted_n:['Promoted','Passés','تم نقلهم'],
// IA
ai_note:['Supervision only: administrators cannot change student results and AI never replaces the teacher\'s pedagogical decisions.','Supervision uniquement : l\'administration ne modifie pas les résultats et l\'IA ne remplace pas les décisions pédagogiques de l\'enseignant.','للإشراف فقط: لا تغيّر الإدارة نتائج التلاميذ ولا يحل الذكاء الاصطناعي محل قرارات الأستاذ التربوية.'],
learning_analysis:['Learning analysis','Analyse des apprentissages','تحليل التعلّم'], ai_recs:['AI recommendations','Recommandations de l\'IA','توصيات الذكاء الاصطناعي'], teacher_validation:['Teacher validation','Validation par les enseignants','مصادقة الأساتذة'],
ai_perf:['AI performance','Performance de l\'IA','أداء الذكاء الاصطناعي'], grammar_d:['Grammar difficulties','Difficultés en grammaire','صعوبات القواعد'], reading_d:['Reading difficulties','Difficultés en lecture','صعوبات القراءة'],
writing_d:['Writing difficulties','Difficultés en écriture','صعوبات الكتابة'], vocabulary_d:['Vocabulary difficulties','Difficultés en vocabulaire','صعوبات المفردات'],
accepted:['Accepted','Acceptées','مقبولة'], modified:['Modified','Modifiées','معدّلة'], refused:['Refused','Refusées','مرفوضة'], pending_review:['Awaiting review','En attente de révision','بانتظار المراجعة'],
suggestions:['Suggestions','Suggestions','الاقتراحات'], tech_errors:['Technical errors','Erreurs techniques','أخطاء تقنية'], total_cost:['Total cost','Coût total','التكلفة الإجمالية'], avg_cost:['Average cost','Coût moyen','متوسط التكلفة'],
// rapports / notifications
r_performance:['Overall student performance','Performance générale des élèves','الأداء العام للتلاميذ'], r_progress:['Results by academic year','Évolution des résultats par année','تطور النتائج حسب السنوات'],
r_subjects:['Performance by subject','Performance par matière','الأداء حسب المواد'], r_schools:['School performance','Performance des établissements','أداء المؤسسات'], r_teachers:['Teacher activity','Activité des enseignants','نشاط الأساتذة'],
r_completion:['Exercise completion rate','Taux de réalisation des exercices','نسبة إنجاز التمارين'], r_difficulties:['Recurrent learning difficulties','Difficultés d\'apprentissage récurrentes','الصعوبات التعليمية المتكررة'],
new_notification:['New notification','Nouvelle notification','إشعار جديد'], recipients:['Recipients','Destinataires','المستلمون'], read:['Read','Lus','المقروءة'],
// paramètres
platform_info:['Platform information','Informations de la plateforme','معلومات المنصة'], platform_name:['Platform name','Nom de la plateforme','اسم المنصة'], languages:['Supported languages','Langues prises en charge','اللغات المدعومة'],
default_lang:['Default language','Langue par défaut','اللغة الافتراضية'], current_year:['Current academic year','Année scolaire courante','السنة الدراسية الحالية'], security:['Security','Sécurité','الأمان'],
session_minutes:['Session duration (minutes)','Durée de session (minutes)','مدة الجلسة (دقائق)'], password_min:['Minimum password length','Longueur minimale du mot de passe','الحد الأدنى لطول كلمة المرور'], max_attempts:['Max failed logins (15 min)','Tentatives max. (15 min)','أقصى محاولات فاشلة (15 دقيقة)'],
super_only:['Only the Super Admin can change this.','Seul le super admin peut modifier ceci.','المسؤول العام فقط يمكنه تعديل هذا.'], permissions:['Permissions','Permissions','الصلاحيات'], perm:['Capability','Capacité','الصلاحية'],
perm_schools:['Manage schools','Gérer les établissements','إدارة المؤسسات'], perm_users:['Manage users','Gérer les utilisateurs','إدارة المستخدمين'], perm_students:['Students & digital profiles','Élèves & dossiers numériques','التلاميذ والملفات الرقمية'],
perm_teachers:['Manage teachers','Gérer les enseignants','إدارة الأساتذة'], perm_curriculum:['Edit curriculum','Modifier les programmes','تعديل المناهج'], perm_ai:['AI supervision','Supervision de l\'IA','الإشراف على الذكاء الاصطناعي'],
perm_reports:['Reports & exports','Rapports & exports','التقارير والتصدير'], perm_notif:['Send notifications','Envoyer des notifications','إرسال الإشعارات'], perm_settings:['Platform settings','Paramètres de la plateforme','إعدادات المنصة'], perm_audit:['Audit logs','Journal d\'audit','سجل العمليات'],
perm_legend:['✓ full · ✓* own school only · 👁 read only · — none','✓ complet · ✓* son établissement uniquement · 👁 lecture seule · — aucun','✓ كامل · ✓* مؤسسته فقط · 👁 قراءة فقط · — لا شيء'],
privacy:['Privacy','Confidentialité','الخصوصية'], backup:['Backup','Sauvegarde','النسخ الاحتياطي'], download_backup:['Download JSON backup','Télécharger la sauvegarde JSON','تنزيل نسخة JSON'],
// colonnes des rapports
c_school:['School','Établissement','المؤسسة'], c_wilaya:['Wilaya','Wilaya','الولاية'], c_students:['Students','Élèves','التلاميذ'], c_avg_score:['Average score','Moyenne','المعدل'], c_year:['Year','Année','السنة'],
c_evaluations:['Evaluations','Évaluations','التقييمات'], c_subject:['Subject','Matière','المادة'], c_code:['Code','Code','الرمز'], c_cycle:['Cycle','Cycle','الطور'], c_status:['Status','Statut','الحالة'],
c_teachers:['Teachers','Enseignants','الأساتذة'], c_teacher:['Teacher','Enseignant','الأستاذ'], c_classes:['Classes','Classes','الأقسام'], c_last_login:['Last login','Dernière connexion','آخر دخول'],
c_type:['Type','Type','النوع'], c_total:['Total','Total','المجموع'], c_accepted:['Accepted','Acceptées','مقبولة'], c_modified:['Modified','Modifiées','معدّلة'], c_refused:['Refused','Refusées','مرفوضة'],
c_pending:['Pending','En attente','قيد الانتظار'], c_completion_rate:['Completion %','Taux de réalisation %','نسبة الإنجاز %'], c_suggestions:['Suggestions','Suggestions','الاقتراحات'], c_students_affected:['Students affected','Élèves concernés','التلاميذ المعنيون'],
no_account:['No account yet?','Pas encore de compte ?','ليس لديك حساب؟'], student_signup:['Student sign-up','Inscription élève','تسجيل التلميذ'], have_account:['Already have an account?','Déjà un compte ?','لديك حساب بالفعل؟'],
register_title:['Create your student account','Créez votre compte élève','أنشئ حساب التلميذ'], student_code:['Lumetra student code (e.g. LUM-00001)','Code élève Lumetra (ex. LUM-00001)','رمز التلميذ في لوميترا (مثال LUM-00001)'],
birth_date:['Date of birth','Date de naissance','تاريخ الميلاد'], full_name:['Full name','Nom complet','الاسم الكامل'], create_account:['Create my account','Créer mon compte','إنشاء حسابي'], confirm_pwd:['Confirm password','Confirmer le mot de passe','تأكيد كلمة المرور'],
pwd_mismatch:['Passwords do not match','Les mots de passe ne correspondent pas','كلمتا المرور غير متطابقتين'], registered_student:['Account created! You can sign in now.','Compte créé ! Vous pouvez vous connecter.','تم إنشاء الحساب! يمكنك تسجيل الدخول الآن.'],
student_not_found:['Code or date of birth is incorrect','Code ou date de naissance incorrect','الرمز أو تاريخ الميلاد غير صحيح'],
};
let LANG = localStorage.getItem('lumetra_lang') || 'en';
const IDX = { en: 0, fr: 1, ar: 2 };
function t(k) { const v = I[k]; return v ? v[IDX[LANG]] : k; }
function applyDir() { document.documentElement.lang = LANG; document.documentElement.dir = LANG === 'ar' ? 'rtl' : 'ltr'; }
function setLang(c) { LANG = c; localStorage.setItem('lumetra_lang', c); applyDir(); }
function applyI18n() { document.querySelectorAll('[data-i]').forEach(e => { e.textContent = t(e.dataset.i); }); }
applyDir();
