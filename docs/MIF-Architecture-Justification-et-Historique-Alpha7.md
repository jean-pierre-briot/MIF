# MIF — Justification Graph et historique des interprétations

**Note de conception et preuve de concept 0.1**  
**Base examinée :** archive `MIF.zip`, noyau TypeScript `0.4.0-alpha.7`, modèle documentaire `MIF 0.4a`  
**Statut :** prototype expérimental, non encore une release MIF.

## 1. Résultat de l'audit

Le code réel possède déjà `Claim`, `ClaimStatus`, `EvidenceRelation`, `ConfidenceAssessment`, `ResponsibleAgent`, `Method`, `Execution`, `Derivation` et une persistance JSON avec validation des références. La fonction `mergeInterpretationDraft` sait traduire des annotations de participants, thérapeutes et chercheurs en Claims et relations avec leurs indices, tout en conservant la provenance.

En revanche, les concepts `Justification`, `ClaimRelation` et l'historique des révisions ne sont pas encore des types persistants dans le noyau. Le modèle conceptuel écrit est ici plus avancé que le code : `JustificationGraph`, `Revision` et les alternatives y sont déjà documentés. `Situation` et `Pattern` génériques ne sont pas encore présents dans `src`.

Les **22 tests d'origine réussissent** après extraction des seuls fichiers pertinents du ZIP.

## 2. Principe retenu

Le modèle doit distinguer :

1. **Fait / mesure / Situation reconnue :** ce qui est établi ou qualifié par des observations et procédures explicites.
2. **Claim interprétatif :** ce qu'un observateur propose à propos de ces observations.
3. **Justification :** pourquoi cette interprétation est considérée comme soutenable, contestable ou rejetable.
4. **Révision :** quand, pourquoi et par qui le statut d'un Claim a changé.

L'observation d'un motif après une intervention ne démontre pas à elle seule que l'intervention l'a causé. L'apparition d'une hypothèse alternative ne rend pas fausse une mesure descriptive antérieure. Deux explications peuvent également être compatibles.

`Provenance` conserve la chaîne de production ; `Justification` explique la pertinence des arguments au regard d'un Claim. Le graphe conserve les liens, mais ne produit pas automatiquement des conclusions ou des révisions : **pas de TMS intégré**.

## 3. Prototype livré sous forme de patch (séparé du ZIP original)

Changements locaux et additifs :

- `Justification` : cible un Claim, cite des `EvidenceRelation`, des Claims prémisses, la méthode éventuelle et l'agent responsable.
- `ClaimRelation` : explicite notamment `alternativeTo`, `compatibleWith` et `contradicts` ; `alternativeTo` n'est pas une exclusion logique.
- `ClaimStatusRevision` : enregistre l'ancien et le nouveau statut, la raison, les indices, les justifications, la responsabilité et le moment de la décision.
- `explainClaim` : produit une **View transitoire** de ce graphe persistant ; remonte aussi les `Derivation` existantes en amont des indices.

Les trois nouvelles collections sont **optionnelles** afin de conserver la lecture des documents alpha.7. L'extension expérimentale `mif-justification-history-poc` v0.1.0 est déclarée lors de l'utilisation du service. La fusion des annotations conserve les nouveaux enregistrements.

## 4. Test scientifique fictif

À partir de la session de référence du dépôt (aucune donnée de patient) :

- Un Claim **descriptif** établit une évolution mesurée de la tessiture.
- Une hypothèse **H1** avance qu'une intervention précédente a influencé cette évolution ; un examinateur la fait passer de `proposed` à `supported` avec justification J1 et révision REV1.
- Une hypothèse **H2** avance une réutilisation du matériau propre du musicien. Elle demeure `proposed` et est déclarée alternative à H1.
- L'examinateur révise H1 de `supported` à `contested` avec REV2, sans effacer REV1 ni J1.
- Le Claim descriptif conserve son statut `supported` : **les doutes sur la causalité ne remettent pas en cause la mesure**.

Le test vérifie également la sérialisation, la validation de toutes les références, la compatibilité avec les documents anciens, la préservation des informations par la fusion participative, et le rejet de transitions périmées ou de justifications liées au mauvais Claim.

**Résultat : 23/23 tests réussis** (22 d'origine + 1 nouveau). Une application indépendante du patch sur la copie intacte des sources du ZIP a été vérifiée, avec succès de la même suite de tests.

## 5. Ce que le prototype ne prétend pas résoudre

- Pas encore de `Situation` ou `Pattern` générique dans le code actuel ; la reconnaissance repose pour l'instant sur `Qualification`, `detectionMethod`, `supportingRefs`, `Execution` et `Derivation`.
- Pas de détection ni d'évaluation causale automatiques, de TMS, d'échelle universelle de confiance, ni de moteur de graphes généraliste.
- Pas de modification de l'import MIDI, des métriques, de la visualisation Web ou des sessions enregistrées.
- La classe ciblée `ClaimStatusRevision` pourra éventuellement être généralisée en `Revision`, uniquement si un besoin concret le justifie.
- La projection `explainClaim` constitue un premier outil d'inspection, pas une interface graphique.

## 6. Prochaine décision architecturale

Examiner ensemble ce prototype avant de le promouvoir à une release : est-ce que la combinaison **`Derivation` pour la construction / reconnaissance** et **`Justification` pour l'interprétation** exprime correctement les deux types de justification discutés ? Si oui, nous pourrons rattacher progressivement les futures `Situations` à ce mécanisme, sans introduire une seconde usine à raisonnement.

> **Principe directeur :** rendre l'histoire scientifique consultable en réutilisant l'existant ; ne pas confondre trace, observation, reconnaissance, interprétation et causalité.
