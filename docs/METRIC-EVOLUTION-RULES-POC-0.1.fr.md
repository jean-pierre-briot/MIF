# MIF - Prototype de reconnaissance qualitative d’évolution des métriques (0.1)

## Objectif

Reconnaître des évolutions simples au fil des contributions d’un même producteur, à partir des **IndicatorTrajectories qui existent déjà** dans MIF. Ne modifier ni les calculs de métriques ni le modèle de connaissances. Produire des propositions de **Descriptive finding** avec les références exactes vers les valeurs, séquences et trajectoires qui les justifient. Leur statut reste **proposed**.

## Les trois métriques retenues

- `pitchRange` : étendue des hauteurs, demi-tons ; exploratoire, sensible aux valeurs extrêmes.
- `durationRange` : étendue des durées de notes, secondes ; sensible aux valeurs extrêmes et à la longueur des phrases.
- `pitchIntervalEntropy` : entropie des intervalles (bits) ; sensible au nombre de notes, sans interprétation stylistique intrinsèque.

Les autres métriques, notamment les similarités au Continuator et les métriques de MusiMetrics, seront évaluées au regard de questions scientifiques explicites avant toute intégration. En particulier, le partenaire de référence d’une comparaison ne doit pas être supposé identique dans une interaction à trois producteurs.

## Règles 0.1 (seuils expérimentaux, non calibrés)

- Au moins 6 contributions, avec 3 contributions dans chaque fenêtre extrême.
- Chaque contribution doit comporter un nombre minimal de notes démontrable via la trajectoire `noteCount` : 4 notes pour les étendues et 5 pour l’entropie des intervalles.
- Les valeurs doivent être finies, sans lacunes ni coordonnées de tour répétées.
- **Augmentation/diminution soutenue** : déplacement de la médiane d’au moins 3 demi-tons (`pitchRange`), 0,18 s (`durationRange`), ou 0,45 bit (`pitchIntervalEntropy`) ET **séparation stricte des plages** des trois premiers et trois derniers tours. Ce critère strict réduit les faux positifs quand les contributions sont très irrégulières.
- **Stabilité** : étendue de toutes les valeurs au plus égale à 2 demi-tons, 0,08 s, ou 0,2 bit respectivement.
- **Fluctuant**, **sans motif clair**, **données insuffisantes** : diagnostic seulement, pas de Claim automatique dans ce premier prototype.

Une proposition indiquant le début d’un changement donne le premier tour après la fenêtre initiale à partir duquel toutes les valeurs restantes satisfont le seuil. Ce repère est calculé, non interprété psychologiquement.

## Installation et exécution

Le patch ajoute **seulement des fichiers nouveaux**. Il peut s’appliquer après le patch Multi-Producer MIDI Import, sans modifier les composants existants. Il **ne modifie pas** l’interface HTML pour cette première étape.

```bash
cd ~/WebstormProjects/MIF
git apply --check ~/Downloads/MIF-Metric-Evolution-Rule-PoC.patch
git apply ~/Downloads/MIF-Metric-Evolution-Rule-PoC.patch
npm test
npm run build
node dist/test/metric-evolution-rules-test.js
```

Pour une séance déjà analysée et sauvegardée par MIF :

```bash
find workspace -name '*.analysis.mif.json'
node dist/app/propose-metric-evolution.js "workspace/sessions/NOM_SESSION/NOM_SESSION.analysis.mif.json"
```

Remplacer le chemin de l’exemple par celui réellement renvoyé par `find`.

Le programme écrit deux nouveaux fichiers à côté du document MIF : `.evolution-proposals.json` (données, preuves, paramètres et règle) et `.evolution-proposals.md` (rapport lisible). **Aucun Claim n’est fusionné automatiquement dans le document source.** Ce format n’est pas le même que `mif-interpretation-draft-0.1` et ne doit pas être importé comme tel.

## Validation effectuée

- Test unitaire de progression, régression, stabilité, fluctuations, données manquantes, durée insuffisante et phrases trop courtes.
- Test intégré sur 16 petits fichiers MIDI synthétiques (8 contributions du joueur et 8 du partenaire), depuis l’import jusqu’à une proposition et ses preuves résolubles dans le document MIF.
- Contrôle des anciens tests du noyau.
- Contrôle sur 18 traces MIDI réelles (9 paires joueur / continuator), avec 6 trajectoires analysées. Les valeurs fluctuent fortement : la version initiale annonçait trop rapidement des tendances ; la règle stricte les classe maintenant comme « fluctuantes » **sans générer de constat de progression artificiel**.

## Limites et étapes suivantes

1. Discussion scientifique des seuils et robustesse face à la taille des contributions ; métriques robustes (percentiles) à étudier.
2. Intégration optionnelle des propositions dans un espace de review avec validation et Justification complète ; le prototype ne modifie pas le Reference Model.
3. Comparaison inter-sessions uniquement après une identification explicite du même participant et du protocole comparable.
4. Examen sélectif de MusiMetrics et des métriques à composante harmonique/tonale dans les contextes où elles ont un sens.

Une évolution d’un indicateur musical ne signifie ni intention d’imitation ni amélioration clinique à elle seule.
