# MIF — Première reconnaissance de Situation composée (PoC 0.1)

## Résultat

Un nouveau reconnaisseur identifie automatiquement une **configuration temporelle composée** constituée de quatre InteractionSequences et de trois relations d'Allen vérifiées :

```
S0 --before--> S1 --overlaps--> S2 --before--> S3
```

Le **Pattern** est la règle réutilisable, la **Situation candidate** est son occurrence reconnue dans une version archivée de la séance. Il s'agit encore d'une projection consultable, non d'un nouvel objet scientifique persistant. Aucune réponse intentionnelle ou lecture forcée n'est déduite automatiquement.

## Essai recommandé dans `Projet21oct26-3`

1. Lancer `npm run workspace` puis ouvrir la séance enregistrée dans **Saved sessions → Open session**. Recharger la page complètement (`Cmd + Shift + R`) si nécessaire.
2. Faire défiler jusqu'à **Linked listening and co-interpretation**. Le **Knowledge Inspector** se trouve désormais dans cette même section, après les outils de revue.
3. Dans le formulaire, sélectionner successivement **Add to evidence** pour les trois relations de votre épisode, *dans n'importe quel ordre* :
   - `before` : S0 → S1 ;
   - `overlaps` : S1 → S2 ;
   - `before` : S2 → S3.

   Les IDs varient selon l'importation : il faut suivre les débuts et fins et les liaisons entre séquences, pas copier les identifiants d'une autre séance.
4. Cliquer **Recognize selected relations**. Si les trois relations sont vérifiables et forment la chaîne attendue, MIF affiche la Situation candidate, les quatre séquences, leurs producteurs attribués et le chevauchement mesuré.
5. Cliquer **Draft descriptive finding**. Cela **préremplit** le texte, le `Statement type`, les trois `evidenceIds`, le statut `Proposed` et la note méthodologique. Vérifier le contenu et le nom d'auteur, puis cliquer **Add statement**.
6. Répéter avec **Draft hypothesis 1** et **Draft hypothesis 2**. Les deux hypothèses restent `Proposed` et les trois relations n'y sont que `Contextualises`, sans confiance numérique.
7. Cliquer **Export interpretation draft** pour télécharger le brouillon. L'export ne modifie pas le document MIF ; utiliser ensuite la fusion `merge:interpretation` habituelle pour obtenir une version archivée consultable avec **Why? / What changed?**.

## Application sur le MIDI du 21 octobre

Une analyse archivée du projet contenait 14 séquences et 13 relations. Le reconnaisseur a retrouvé **deux occurrences** de `before–overlaps–before` ; celle correspondant à votre sélection a pour bornes :

- S0 (Continuator, selon la piste attribuée) : **79,4125–91,2823 s** ;
- S1 (Joueur) : **92,4469–96,6323 s** ;
- S2 (Continuator) : **96,2260–102,5198 s** ;
- S3 (Joueur) : **105,6604–107,2635 s**.

Le chevauchement central vaut **0,40625 s**. Les identifiants de séquences de cette archive antérieure diffèrent de ceux affichés lors de votre dernier import : c'est normal.

Cette reconnaissance peut être qualifiée de **tuilage temporel**. La qualification de « turn » et l'analyse des mécanismes de lecture forcée exigent des règles/provenances supplémentaires et doivent rester des hypothèses ou des questions ouvertes à ce stade.

## Ce qui est automatisé / ce qui ne l'est pas

**Automatisé :** recherche d'un motif temporel sur plusieurs séquences, vérification des trois prédicats par leurs méthodes et paramètres enregistrés, association aux producteurs attribués lorsque c'est possible, génération de propositions de Statements et de leurs indices.

**Pas automatisé :** détermination de l'intention, évaluation clinique, validation de H1 contre H2, classement de ces dernières comme `Supported`, création d'une `Justification` formelle ou d'une relation `alternativeTo`, promotion de la Situation candidate dans le modèle persistant.

Cette réserve est essentielle pour notre distinction entre reconnaissance descriptive et inférence interprétative.

## Vérification et compatibilité

Sur la branche de développement préparée à partir du patch **Review Editor Ergonomics**, la compilation et les **34 tests** passent. Le prototype n'exige aucune migration des anciens documents ou brouillons. Le serveur n'ajoute qu'une route de consultation, sans écriture. La vérification du parcours interactif dans le Chrome de votre Mac reste à effectuer : le Chromium headless de cet environnement n'a pas démarré correctement, bien que les tests de structure, de reconnaissance et d'API aient réussi.

Le patch est incrémental : **ne pas réappliquer** les précédents correctifs déjà installés. Vérifier d'abord `git apply --check`.
