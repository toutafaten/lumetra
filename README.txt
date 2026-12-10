VOIR ../INSTALL.txt pour l'installation complète.

LUMETRA – Admin web (PHP + HTML + CSS + JS)
1. Importer dans MySQL, dans cet ordre : lumetra.sql, donnees_demo.sql, migration_enseignant.sql,
   migration_eleve.sql, migration_admin_web.sql, migration_enseignant_web.sql, migration_eleve_web.sql
2. Copier le dossier "web" dans htdocs (ex. C:\xampp\htdocs\lumetra\web)
3. Vérifier la connexion MySQL en haut de web/inc.php (root / mot de passe vide par défaut)
4. Ouvrir http://localhost/lumetra/web/login.php
   Super admin : superadmin@lumetra.dz / password      Admin d'école : admin@lumetra.dz (mot de passe défini à l'installation)
Le dossier web/uploads doit être accessible en écriture (fichiers des cours).

ESPACE ENSEIGNANT (web/teacher) : même page de connexion (login.php), redirection automatique selon le rôle.
   Enseignante de démonstration : benali@lumetra.dz / password (4 classes de collège, 32 élèves, historique M1→M4)
   Autres enseignants : salma.nasraoui@lumetra.dz, nadia.meziane@lumetra.dz... / password

ESPACE ÉLÈVE (web/student) : inscription sur register.php (code Lumetra + date de naissance), connexion sur login.php.
   Élèves de démonstration (mot de passe : password) : ines.guendouz@eleve.lumetra.dz (4AM, série de 18 jours),
   sarah.mehdi@eleve.lumetra.dz (3AM), chaima.seddiki@eleve.lumetra.dz (4AM), amine.benali@eleve.lumetra.dz (1AM)
Dossiers web/uploads/avatars et web/uploads/portfolio : doivent être accessibles en écriture.
