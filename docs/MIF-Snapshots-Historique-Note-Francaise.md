# MIF — Historique des preuves : troisième expérience validée

**22 octobre 2026 — Note de travail pour le Reference Model**  
**Base :** noyau 0.4.0-alpha.7 avec les deux correctifs précédents (Justification/History et Temporal Recognition).

## Question

Comment retrouver exactement les observations, métriques, méthodes et interprétations à partir desquelles une justification historique a été produite, même après une correction des données ?

## Constat dans le code

Une référence MIF se limite actuellement à `{ id, entityType }`. Le validateur et l'index des entités imposent un identifiant unique *dans un document*. Les objets scientifiques n'ont pas de mécanisme universel de versions accessibles par leur identifiant. Ajouter un champ `version` aux références sans modifier la résolution et la persistance serait trompeur.

## Proposition minimaliste vérifiée

Conserver, à chaque étape historiquement significative, un **instantané complet du document MIF** dans une enveloppe externe. Chaque instantané comprend les données JSON originales, une date de capture, la référence au document, et une empreinte `SHA-256` de son contenu. Une référence historique devient ainsi `(snapshotId, entityType, id)`.

On ne modifie ni le modèle `MifDocument` ni les `EntityReference` actuels. On réutilise les inspecteurs `explainTemporalRelation` et `explainClaim` sur la version archivée.

## Test 1 : reconnaissance temporelle

- T1 : A = [0,2] s, B = [3,5] s. La relation `before` est cohérente.
- T2 : A est corrigée en [0,4] s, *sans changer son id*, pour reproduire volontairement le problème.
- Une explication demandée sur le document T2 déclare à juste titre la relation stockée `before` incohérente avec les nouvelles données.
- L'explication fondée sur **l'instantané T1** retrouve les valeurs originales et conclut de nouveau `consistent`.
- Une référence épinglée à T1 refuse d'être résolue silencieusement dans l'instantané T2.

## Test 2 : interprétation

Un Claim descriptif, initialement `supported`, devient `contested` à la suite d'une révision explicite. L'instantané T1 conserve le statut initial et l'instantané T2 contient le nouveau statut ainsi que l'enregistrement de sa révision.

## Résultats techniques

- Compilation TypeScript : OK.
- **25/25 tests réussis** (22 tests initiaux + 3 prototypes complémentaires).
- Démonstration : `npm run demo:snapshot:history`.
- Compatibilité : aucune migration des documents MIF 0.4a, aucune modification de l'interface, des importateurs MIDI ou des métriques.

## Limites — importantes

Cette expérience établit **la possibilité** de rejouer une justification historique à partir d'un document archivé, pas encore la conservation automatique des archives dans le Workspace. Les instantanés doivent être créés *avant* la perte des anciennes valeurs, puis stockés durablement. Leur empreinte détecte une modification de contenu, mais ne constitue pas une signature d'authenticité. L'archivage du document entier duplique des données ; nous ne devrons optimiser ce point que si son coût devient concret.

## Décision proposée

Adopter provisoirement une règle architecturale simple : **aucune justification persistante ne doit être réinterprétée silencieusement avec des observations révisées**. Tant qu'un instantané archivé existe, l'inspection doit utiliser cette version. Sinon elle doit dire que la base historique n'est plus disponible.

Ce choix laisse ouvertes deux optimisations futures : un catalogue d'archives automatiques dans le Workspace et, seulement si nécessaire, un mécanisme plus fin de versions d'objets. Nous n'ajoutons pas aujourd'hui de gestionnaire générique des versions, de nouvelles couches de connaissances ou de TMS.

> En résumé : versionner d'abord **les documents qui justifient nos conclusions**, sans imposer prématurément un versionnement universel de chaque élément du modèle.
