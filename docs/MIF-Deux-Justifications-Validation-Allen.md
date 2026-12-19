# MIF - Validation du second cas de justification

**Date :** 22 octobre 2026  
**Base :** noyau TypeScript `0.4.0-alpha.7` et PoC experimental Justification/History 0.1  
**Statut :** deuxieme preuve de concept, pas encore une nouvelle release.

## Resultat principal

Nous avons execute, dans le code existant, la reconnaissance d'une relation temporelle entre deux sequences synthetiques :

- A : [0, 2] secondes ;
- B : [3, 5] secondes ;
- epsilon enregistre : 0,000001 seconde.

Le reconstructeur produit `TemporalRelation: before`. Un nouveau service de consultation retrouve les deux `InteractionSequence`, leur `Derivation`, l'`Execution`, la `MethodVersion` et le `ParameterSet`. Il teste ensuite explicitement le critere du reconstructeur :

```text
A.endSeconds < B.startSeconds - epsilonSeconds
2            < 3              - 0.000001
2            < 2.999999       -> true
```

Verdict : `consistent` (coherence locale avec les intervalles actuellement stockes). Ce verdict ne prouve pas la fiabilite du capteur ni l'authenticite de la trace originale.

## Cas negatifs et limites

Si la relation stockee est remplacee par `meets` alors que les intervalles restent inchanges, le service signale `inconsistent`. La validation structurelle du document, elle, peut encore reussir : la coherence scientifique requiert une verification semantique.

En absence de derivation, de parametre epsilon, ou lorsque la version de l'algorithme est inconnue, le service retourne `notEvaluable`, sans inventer de preuve.

Les cas `meets` (avec une tolerance non nulle) et `equal` ont aussi ete testes. Pour l'instant, les autres relations ne sont pas rejouees, et le noyau actuel ne couvre pas les treize relations d'Allen : il ne faut pas interpreter cette experience comme un moteur d'algebre des intervalles complet.

## Decision architecturale proposee

**Cas de reconnaissance deterministe :** conserver la provenance dans `Derivation / Execution / ParameterSet`, puis fournir une vue `Why?` qui reevalue le critere de reconnaissance quand les donnees le permettent.

**Cas d'interpretation epistemique :** conserver les `Justification`, `EvidenceRelation`, hypotheses alternatives et `ClaimStatusRevision` du PoC precedent.

Les deux chemins sont navigables et explicables, mais les objets persistants ne sont pas obligatoirement identiques. Nous n'avons donc pas cree de classe `RecognitionJustification`, `Situation`, `Pattern`, ni de TMS.

**Point encore ouvert :** si les intervalles source sont modifies apres la reconnaissance, un recalcul avec leurs nouvelles valeurs ne constitue pas une reconstruction fidele du raisonnement historique. Une persistance scientifique complete exigera des versions ou snapshots immuables des entrees.

## Verification technique

- Construction TypeScript : OK.
- Tests : **24/24** (22 originaux + justification/historique + reconnaissance temporelle).
- Persistance JSON : round-trip OK.
- Compatibilite du MIF 0.4a original : preservee dans le prototype.
- Interface utilisateur, importeurs MIDI et metriques : inchanges.

Commandes du prototype :

```sh
npm test
npm run demo:allen:why
```

## Prochaine decision

Relire et eventuellement accepter l'ADR `docs/ADR-TEMPORAL-RECOGNITION-EXPLANATION-0.1.md`. Puis choisir les exigences minimales de versionnement des entrees avant la release candidate `0.4.0-alpha.8`. Cette etape validera la traçabilite des reconnaissances dans le temps sans amplifier prematurement le Reference Model.
