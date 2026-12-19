# MIF — Persistance de l'historique dans le Workspace

**Note d'architecture — prototype expérimental 0.1 (22 octobre 2026)**

## Pourquoi cette étape ?

Les trois prototypes précédents ont validé : (1) la justification d'une interprétation et ses révisions ; (2) l'explication d'une reconnaissance temporelle d'Allen ; (3) la conservation d'un document MIF complet comme instantané identifié par SHA-256. Il manquait un point pratique : **conserver automatiquement et durablement ces instantanés lorsque le Workspace crée ou modifie une interprétation scientifique**.

L'inspection du code `0.4.0-alpha.7` montre que les importations Web/Logic enregistrent déjà un document MIF, un manifeste de sources MIDI, une projection de métriques et les MIDI eux-mêmes. La révision interprétative est aujourd'hui produite par la commande `npm run merge:interpretation`, qui écrit un fichier `*.reviewed.mif.json` ; le serveur n'offre pas encore de formulaire d'édition persistante.

## Décision : une archive par séance, sans migration du Reference Model

Pour chaque nouvelle séance créée via l'interface locale, MIF inscrit automatiquement le **premier état du document** dans `workspace/sessions/<seance>/history/`. Lorsque la commande de fusion d'interprétation enregistre un document dans ce même dossier, elle archive **l'état de départ**, puis **le résultat validé**. Si un fichier interprété existant doit être remplacé, son contenu précédent est également préservé.

L'archive comporte deux espaces :

- `history/snapshots/` : fichiers `*.snapshot.json.gz`, contenant des documents complets, compressés et identifiés par leur empreinte SHA-256. Deux versions de même contenu réutilisent le même fichier.
- `history/events/` : petits fichiers JSON immuables qui enregistrent *quand*, *pourquoi*, *de quel fichier*, et *à partir de quelle version antérieure* un état a été conservé.

Nous évitons ainsi de modifier `EntityReference`, `Claim`, `Justification` ou le modèle des documents existants. **Les archives ne constituent pas un deuxième modèle de connaissances** : elles préservent les états successifs du modèle existant.

## Exemple : intervention du thérapeute et révision

1. **T1 :** un document d'analyse est créé avec ses observations et relations musicales ; une première archive est conservée.
2. **T2 :** le thérapeute ou le chercheur ajoute l'hypothèse H1, « une intervention a influencé le jeu du patient » ; la fusion crée un document interprété, conservé comme nouvelle version.
3. **T3 :** une analyse complémentaire suggère l'explication alternative H2 ; une évaluation explicite révise le statut de H1. L'ancienne version conserve son statut précédent et les justifications qui le soutenaient.
4. **T4 :** le fichier interprété est réécrit ; MIF archive **avant** le remplacement l'ancien contenu, puis archive le nouveau. Les deux restent consultables.

Nous conservons la différence fondamentale : *la réception d'une observation n'entraîne pas mécaniquement une révision*. C'est une opération scientifique distincte et justifiée.

## Où consulter l'historique ?

Le prototype ajoute deux routes en lecture seule au serveur local habituel :

```text
http://127.0.0.1:8765/api/sessions/NOM-DE-SEANCE/history
http://127.0.0.1:8765/api/sessions/NOM-DE-SEANCE/history/sha256-EMPREINTE
```

La première renvoie une liste d'événements avec leur lien `snapshotUrl` ; ce lien permet de récupérer le document historique exact. **Ce n'est pas encore une visualisation graphique dans le Workspace.**

## Validation

- **26 tests sur 26 réussis** sur une copie isolée des sources (22 tests du noyau d'origine et les quatre tests expérimentaux successifs).
- Un essai HTTP indépendant confirme l'importation MIDI via le serveur, l'archivage initial, la récupération de l'historique, puis l'exécution réelle de `merge:interpretation` et l'ajout de la version révisée.
- Les tests vérifient aussi la conservation du contenu remplacé, la détection d'une archive corrompue, les liens vers la version précédente et le refus de chemins d'accès non valides.

## Limites à respecter

- **Prototype, pas encore release officielle `0.4.0-alpha.8`.** Le code tourne, mais la politique de conservation et l'interface doivent encore être validées ensemble.
- Les séances existantes ne sont pas modifiées et ne gagnent pas artificiellement un passé : l'archivage commence lors des nouvelles opérations intégrées.
- Une édition manuelle du JSON, ou un logiciel externe qui modifie un document sans passer par le service, n'est pas automatiquement historisé. Les futures révisions de Claims par l'interface devront invoquer le même service.
- Les snapshots sont compressés mais restent des copies complètes : il faudra mesurer les coûts sur un corpus réel avant de concevoir des deltas.
- Une somme SHA-256 assure la cohérence du contenu relativement à son identifiant, **pas** une preuve cryptographique de son auteur. Les sauvegardes restent nécessaires.
- Une interruption du processus entre l'écriture d'un document et de son événement d'historique pourrait nécessiter une récupération manuelle. Le prototype ne revendique pas une transaction multi-fichiers parfaite.

## Suite proposée

**Ne pas changer l'architecture de MIF pour une simple question de stockage.** La prochaine avancée devrait être une *vue « Why? / What changed? »* permettant de sélectionner une version historique et de consulter ses justifications, après validation de cette première persistance sur votre Mac.
