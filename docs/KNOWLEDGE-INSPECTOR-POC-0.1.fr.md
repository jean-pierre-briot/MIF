# MIF — Première interface Why? / What changed?

**Note de livraison — prototype expérimental du 23 octobre 2026**

## Objectif

Rendre les connaissances construites par MIF **inspectables depuis le Workspace**, sans confondre observations, critères de reconnaissance, arguments interprétatifs et changements de statut. Notre scénario de référence reste celui du patient, du Continuator et du musicothérapeute, avec différentes interprétations possibles d'une évolution musicale.

Cette livraison ajoute un **panneau repliable, en lecture seule**, à la page habituelle du Workspace (`http://127.0.0.1:8765/`). Il travaille exclusivement avec les instantanés scientifiques déjà archivés et validés.

## Ce que l'utilisateur peut faire

1. Démarrer `npm run workspace`, sélectionner une séance dans **Saved sessions…**, puis cliquer sur **Open session**. Le panneau **Knowledge inspector — Why? / What changed?** s'ouvre sous le formulaire de nouvelle analyse.
2. Choisir un événement dans **Archived version**. Les événements peuvent référencer un même contenu mais décrire différentes étapes de révision ; le panneau respecte cette identité événementielle.
3. Choisir un **Claim**. `Why?` affiche : texte et statut, EvidenceRelations, Justifications explicites et leurs limites, Claims alternatifs, historique des décisions de statut et provenance en amont. Le détail des Derivations peut être déplié.
4. Lire **What changed?** : comparaison avec la version **parente enregistrée**, non avec une version arbitraire. Les créations, disparitions, changements de statut et nouvelles justifications apparaissent. Les motifs de décision sont affichés lorsqu'ils ont réellement été consignés.
5. Facultativement, sélectionner une **relation temporelle**. Le panneau applique la règle de reconnaissance documentée à l'intervalle et à la tolérance archivés ; il indique `consistent`, `inconsistent` ou `notEvaluable`.

Les données sont chargées par trois nouveaux endpoints locaux en lecture seule. Un document complet de plusieurs Mo n'est plus envoyé au navigateur pour chaque simple explication : le serveur construit des projections réduites.

## Deux précautions épistémologiques importantes

- L'absence de justification explicite est annoncée comme telle ; une relation « supports » ne constitue pas automatiquement une démonstration scientifique.
- Une reconnaissance cohérente avec ses intervalles MIDI n'est pas une preuve d'une réponse intentionnelle du patient. La vue distingue origine technique, vérification d'un critère et interprétation causale.

## Limites

L'interface ne modifie **aucun Claim**, ne crée **aucune hypothèse** et n'écrit **aucun snapshot**. Elle lit les archives construites lors de l'analyse ou après la fusion de brouillons d'interprétation. La création d'une annotation dans l'ancien formulaire du navigateur reste un **brouillon exporté** : tant que ce brouillon n'a pas été fusionné par la commande `merge:interpretation`, il n'apparaît pas dans les versions scientifiques archivées.

Pour les séances antérieures à la persistance de l'historique, la vue signale qu'aucun historique n'est disponible ; le passé ne peut pas être reconstruit après coup.

La comparaison porte sur les **Claims** (contenu, statut, evidence, justifications, relations et révisions), pas encore sur les modifications de chaque note ou chaque résultat métrique. La liste des relations temporelles est limitée aux 100 premières pour garder la commande raisonnable, et les preuves vérifiables concernent les règles temporelles documentées, non l'ensemble de l'algèbre d'Allen.

## Validation

- **28 tests sur 28** : 26 tests existants, plus deux nouveaux tests (projections et routes HTTP en contexte réel).
- Vérification navigateur : accès à une séance synthétique, consultation d'une hypothèse ajoutée, comparaison de versions, retour à l'état initial et vérification du critère `meets` ; aucune erreur JavaScript.
- Compilation TypeScript vérifiée. Aucune modification des importateurs MIDI, des métriques, du schéma du document MIF, ni des mécanismes existants de sauvegarde de session.

Ce prototype **n'est pas encore une release officielle `0.4.0-alpha.8`**. La validation sur le Mac et sur des séances réelles précédera la consolidation.

## Installation sur la branche déjà validée

Cette livraison suppose que le **patch Combined** ainsi que le **patch Snapshot + Workspace History** sont déjà appliqués, conformément à nos validations précédentes.

Télécharger `MIF-Knowledge-Inspector-Incremental-after-Workspace-History.patch` dans `~/Downloads`, puis, dans le dossier `~/WebstormProjects/MIF` :

```bash
cd ~/WebstormProjects/MIF
git status
git apply --check ~/Downloads/MIF-Knowledge-Inspector-Incremental-after-Workspace-History.patch
git apply ~/Downloads/MIF-Knowledge-Inspector-Incremental-after-Workspace-History.patch
npm test
npm run workspace
```

Ne pas exécuter `git apply` si `git apply --check` signale une erreur. Si `npm run workspace` renvoie `EADDRINUSE`, arrêter le précédent serveur sur le port 8765, puis relancer celui-ci.

Pour obtenir une véritable version revue et archivée d'un brouillon exporté depuis le navigateur (chemins à adapter) :

```bash
npm run merge:interpretation -- \
  workspace/sessions/MA-SEANCE/MA-SEANCE.analysis.mif.json \
  chemin/vers/mon-interpretation-draft.json
```

Cette commande écrit normalement le document `MA-SEANCE.reviewed.mif.json` dans le même dossier Workspace, puis enregistre le nouvel état dans l'historique. Recharger ensuite la séance ou cliquer sur **Refresh history**.

## Suite envisagée

Valider ce panneau sur une vraie séance de travail, avec au moins un Claim interprétatif et une révision enregistrée. Après cette vérification, consolider les quatre prototypes dans une première candidate `0.4.0-alpha.8`, sans ajouter de moteur TMS ni d'ontologie générale de connaissances.
