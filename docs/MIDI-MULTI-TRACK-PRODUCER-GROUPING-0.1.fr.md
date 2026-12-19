# MIF - Plusieurs pistes MIDI par producteur (PoC 0.1)

## Origine du probleme

Un exemple synthetique contient six pistes porteuses de notes, trois pour chacun de deux producteurs. Le canal MIDI est un indice a verifier dans l'outil d'enregistrement : il ne constitue pas en lui-meme une preuve d'identite.

**Note de version :** cette note decrit le premier regroupement par producteur. Le PoC 2 le remplace par le choix explicite d'une instance de producteur, independante du label et du role (voir [Investigation PoC 2](INVESTIGATION-POC-2.md)).

## Correction

- Toutes les pistes MIDI importees restent des `Source` distinctes : chaque note garde sa provenance d'origine (piste, ticks, canal).
- Le formulaire accepte maintenant plusieurs pistes portant exactement le meme label et le meme role. Elles sont associees au meme `Participant` par un `producerKey` explicite pour cette session.
- Des roles differents ne peuvent pas partager le meme label de producteur dans l'interface.
- Les importations historiques sans `producerKey` conservent strictement l'ancienne relation 1 Source -> 1 Participant.
- Le bouton `Suggest grouping by MIDI channel (review)` remplit des groupes candidats pour deux canaux uniques. **Les attributions doivent etre controlees par l'utilisateur avant l'analyse** : les canaux n'etablissent pas l'identite d'un producteur.
- `Sources` et `Participants` restent distincts dans le document MIF. Les justifications d'un Participant et de son role couvrent toutes les Sources explicitement regroupees.

## Exemple synthetique (indices internes des pistes)

| Pistes | Canal | Role suppose | Label |
|--|--|--|--|
| 1, 2, 3 | 1 | Human musician | Player |
| 4, 5, 6 | 2 | Generative system | Continuator |

Si le mapping confirme cette attribution, l'import donne **6 Sources et 2 Participants**. Sinon corriger les roles et labels manuellement. Des pistes issues de producteurs differents doivent avoir des labels differents, meme si elles partagent un canal MIDI.

## Installation

Ce patch s'applique **apres** `MIF-Multi-Producer-MIDI-Import-after-Interaction-Timeline.patch`. Il ne touche pas au prototype des evolutions de metriques.

```sh
cd ~/WebstormProjects/MIF
git apply --check ~/Downloads/MIF-MIDI-Multi-Track-Producer-Grouping-after-Multi-Producer.patch
git apply ~/Downloads/MIF-MIDI-Multi-Track-Producer-Grouping-after-Multi-Producer.patch
npm test
npm run build
node dist/test/multi-track-producer-grouping-test.js
npm run workspace
```

Arreter d'abord l'ancien serveur et recharger Chrome avec Cmd+Shift+R. Importer un fichier MIDI synthetique genere pour le test; les anciennes analyses sauvegardees ne changent pas. La verification des annotations doit se faire sur cette nouvelle analyse.

## Limites

- Le regroupement est explicite et local a la session ; il ne prouve pas la meme identite d'un producteur entre sessions.
- Les `SourceSequence` et les segments restent distincts par piste. Des enregistrements simultanes d'un meme producteur peuvent donc necessiter un futur regroupement de contributions pour certaines analyses de `turn` ou de similarite. Ne pas interpreter automatiquement un overlap intra-producteur comme une interaction entre deux agents.
- Les roles affiches sont des hypotheses d'importation tant que les pistes et canaux n'ont pas ete verifiees dans l'outil d'enregistrement.

## Tests

Test synthetique 6 pistes/2 producteurs : 6 Sources, 2 Participants, 6 notes, 6 contributions, provenance conservee, MIF document valide, et non-regression sur l'ancienne attribution 1:1.
