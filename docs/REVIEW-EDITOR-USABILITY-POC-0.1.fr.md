# MIF — Amélioration de la saisie des statements et hypothèses

**Statut :** prototype expérimental de l'interface participative, après Allen13 et Knowledge Inspector.
**Portée :** ergonomie du formulaire `web/metrics-report.html`, sans changement du Reference Model ni du format `mif-interpretation-draft-0.1`.

## Motivation

La saisie rapide de C1, H1 et H2 sur une séance réelle avait révélé deux difficultés : « Add Claim » paraît réserver le formulaire aux seuls constats, et la relation temporelle choisie dans le Knowledge Inspector se situe trop loin du formulaire d'interprétation. De plus, le formulaire conservait les choix de confiance et de relation probante d'une annotation précédente, d'où le risque de donner à une hypothèse la confiance de 1 appropriée seulement à un constat explicitement vérifié.

## Modifications

1. **Vocabulaire visible.** Le formulaire est renommé **Add a statement or hypothesis** ; le bouton devient **Add statement**. En interne, tout reste un `Claim`. Aucun `Hypothesis` de substitution n'est introduit dans le noyau.
2. **Choix local des relations.** Un sélecteur de relations temporelles, avec filtre par type ou identifiant, est placé juste au-dessus du texte à saisir. Il lit les relations de la version sélectionnée dans le Knowledge Inspector, si son document est celui de la vue de métriques. Aucune nouvelle persistance et aucune mutation des archives.
3. **Plusieurs preuves.** `Use instead` remplace les références sélectionnées par la relation choisie ; `Add to evidence` ajoute la relation à la liste, sans doublons. Les éléments peuvent être retirés individuellement ou en bloc. La sélection habituelle par un graphique continue de fonctionner. Le brouillon utilise le champ **`evidenceIds`**, déjà compatible avec plusieurs identifiants.
4. **Valeurs prudentes pour les nouveaux énoncés.** Après l'ajout ou la sauvegarde d'une annotation, les champs retrouvent `Proposed`, `Contextualises`, et une confiance numérique vide. L'auteur, la perspective et les preuves restent accessibles pour une saisie successive rapide. Rien n'interdit de sélectionner explicitement `Supported` et une confiance numérique si une méthode les justifie.
5. **Messages locaux et corrections avant export.** Les erreurs sont affichées juste sous les boutons d'ajout. Les annotations du brouillon local peuvent être `Edit` ou `Remove`. Leur identifiant et leur date de création sont conservés pendant une édition. L'export est refusé si un formulaire d'édition reste ouvert.

## Limites maintenues volontairement

- L'annotation d'un brouillon ne crée ni `Justification` détaillée, ni lien explicite `alternativeTo`, ni révision de statut. Seule la fusion ultérieure constitue un document MIF enrichi.
- Le sélecteur local reflète **au plus les 100 relations déjà projetées par le Knowledge Inspector** ; il ne s'agit pas d'une recherche sur toutes les relations du document. Les anciennes versions sont consultables, mais l'interface ne garantit pas qu'une référence issue d'un ancien état soit toujours présente dans la version active : la fusion reste autoritaire sur la validité des ID.
- La confiance numérique reste librement saisie dans `[0,1]`, sans calibration statistique automatique.
- Les préférences de formulaire et les annotations non exportées restent en mémoire de page. Recharger la page perd un brouillon non exporté ; l'export JSON reste nécessaire.
- Les sources métriques peuvent ajouter plusieurs références (résultat, séquences, etc.) à une même sélection ; cela est affiché explicitement dans les puces.

## Validation

- **31/31 tests TypeScript** : 30 tests de base Allen13 + un test de non-régression couvrant un Claim descriptif et une hypothèse proposée avec deux preuves et sans confiance héritée.
- Test d'interaction avec **Chromium headless** sur une vue synthétique en mémoire : sélection locale, filtre, ajout multiple, saisie C1/H1, réinitialisation des valeurs, édition, suppression et contrôle des annotations. **Aucune erreur JavaScript**.
- Le patch ne touche ni au chargeur MIDI, ni au reconstructeur temporel, ni au Workspace historique, ni au format de sérialisation.

## Installation

À partir de la branche ayant reçu `MIF-Allen13-and-Claims-After-Knowledge-Inspector.patch` :

```bash
cd ~/WebstormProjects/MIF
git status
git apply --check ~/Downloads/MIF-Review-Editor-Ergonomics-after-Allen13.patch
git apply ~/Downloads/MIF-Review-Editor-Ergonomics-after-Allen13.patch
npm test
npm run workspace
```

N'exécuter `git apply` que si `--check` est silencieux ; aucune modification du projet macOS n'a été effectuée depuis notre environnement de test.
