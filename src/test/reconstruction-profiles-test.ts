import { SequentialIdFactory } from "../core/id.js";
import { createObservationImportDocument } from "../document/import-document.js";
import { segmentedInteractionFixture } from "../examples/synthetic-midi.js";
import { SegmentInteractionReconstructor } from "../interaction/reconstruction/segment-reconstructor.js";
import { TwoTrackMidiAdapter } from "../observation/adapters/two-track-midi.js";
import { SilenceSegmenter } from "../observation/segmentation/silence-segmenter.js";
import {
  continuatorParticipantResolver,
  guidedInteractionParticipantResolver
} from "../profiles/reconstruction-profiles.js";
import { assert, assertEqual } from "./assert.js";

const nowValue = "2026-08-04T00:00:00.000Z";

function baseDocument(namespace: string, guided = false) {
  const ids = new SequentialIdFactory(namespace);
  const imported = new TwoTrackMidiAdapter().import({
    resource: { name: "profile-fixture.mid", bytes: segmentedInteractionFixture() },
    ...(guided ? {
      trackMappings: [
        { trackIndex: 1, sourceKind: "humanInput" as const, label: "Learner" },
        { trackIndex: 2, sourceKind: "referencePerformer" as const, label: "Reference musician" }
      ]
    } : {})
  }, { idFactory: ids, now: () => nowValue });
  const document = createObservationImportDocument({
    idFactory: ids,
    importResult: imported,
    prototypeVersion: "0.4.0-alpha.7",
    createdAt: nowValue
  });
  const segmented = new SilenceSegmenter({ silenceThresholdSeconds: 1.0 }).segmentDocument(
    document,
    { idFactory: ids, now: () => nowValue }
  );
  return { ids, document: segmented.document };
}

const continuatorBase = baseDocument("continuator-profile-test");
const continuator = new SegmentInteractionReconstructor({
  participantResolver: continuatorParticipantResolver
}).reconstructDocument(continuatorBase.document, {
  idFactory: continuatorBase.ids,
  now: () => nowValue
}).document;
assert(continuator.interaction.roleAssignments.some(item => item.roleTerm === "continuator:humanMusician"), "Continuator human role");
assert(continuator.interaction.roleAssignments.some(item => item.roleTerm === "continuator:continuatorSystem"), "Continuator system role");
assert(continuator.interaction.qualifications.some(item => item.term === "continuator:generatedContribution"), "Continuator contribution qualification");

const guidedBase = baseDocument("guided-profile-test", true);
const guided = new SegmentInteractionReconstructor({
  participantResolver: guidedInteractionParticipantResolver
}).reconstructDocument(guidedBase.document, {
  idFactory: guidedBase.ids,
  now: () => nowValue
}).document;
assertEqual(guided.interaction.participants.find(item => item.label === "Reference musician")?.participantKind, "human", "reference performer kind");
assert(guided.interaction.roleAssignments.some(item => item.roleTerm === "guided:learner"), "guided learner role");
assert(guided.interaction.roleAssignments.some(item => item.roleTerm === "guided:referencePerformer"), "guided reference role");
console.log("reconstruction-profiles-test: PASS");
