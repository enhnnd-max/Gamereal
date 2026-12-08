# Plan de réécriture Lumies : Godot -> Three.js

Objectif : même rendu, jeu beaucoup plus léger (environ 2-3 Mo au lieu de 10 Mo).
Méthode : une étape à la fois. Les étapes 8 et 9 sont livrées dans cette passe, puis on s'arrête.
Le nouveau jeu Three.js est dans `web-new/` ; sa copie publique est `web/new/`.
La racine publique `web/` redirige vers `/new/` ; l'ancien export Godot a été retiré.

- [x] 3. Personnage 3D : modèle, options, aperçu
- [x] 4. Création et personnalisation du personnage
- [x] 5. Le terrain : sol, route, clôture, forêt, ciel, herbe
- [x] 6. Monde jouable : joueur, caméra, joystick, collisions
- [x] 7. Objets, outils et sac
- [x] 8. Actions : défricher, creuser, semer et effets de coup (pose de murs volontairement exclue)
- [x] 9. Sauvegarde complète, finitions, optimisation mobile, vérification visuelle, suppression du vieil export
