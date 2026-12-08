# Plan de réécriture Lumies : Godot -> Three.js

Objectif : même rendu, jeu beaucoup plus léger (environ 2-3 Mo au lieu de 10 Mo).
Méthode : une étape à la fois. Chaque étape est déployée, puis on s'arrête.
Le nouveau jeu est dans `web/` (Three.js en local, sans étape de build).
L'ancien export Godot est conservé dans `web-godot/` (non déployé).

- [ ] 1. Fondations + écran de chargement + menu principal
- [ ] 2. Autres menus : Jouer, Options, Crédits, Annonce du terrain
- [ ] 3. Personnage 3D : modèle, options, aperçu
- [ ] 4. Création et personnalisation du personnage
- [ ] 5. Le terrain : sol, route, clôture, forêt, ciel, herbe
- [ ] 6. Monde jouable : joueur, caméra, joystick, collisions
- [ ] 7. Objets, outils et sac
- [ ] 8. Actions : défricher, creuser, semer, murs, effets de coup
- [ ] 9. Sauvegarde complète, finitions, perf mobile, comparaison visuelle, suppression du vieil export
