import { temporalExtent } from "../core/model.js";
import { SequentialIdFactory } from "../core/id.js";
import type { ObservedMusicalEvent } from "../observation/model.js";
import { compareSequenceMaterial, lcsAndLongestRun } from "../analysis/services/sequence-similarity.js";
import { crossActorOnsets } from "../analysis/services/overlap-entries.js";
import { assessOnsetRegime } from "../analysis/evolution/onset-regimes.js";
import { phraseGapConfiguration } from "../analysis/services/phrase-gap.js";
import { runReconstructedAnalysisPipeline } from "../analysis/services/reconstructed-analysis-pipeline.js";
import { projectPersistedSessionAnalysis } from "../analysis/services/persisted-session-analysis.js";
import { buildSessionMetricsViewModel } from "../presentation/session-metrics-view.js";
import { TwoTrackMidiAdapter } from "../observation/adapters/two-track-midi.js";
import { segmentedInteractionFixture } from "../examples/synthetic-midi.js";
import { continuatorParticipantResolver } from "../profiles/reconstruction-profiles.js";
import { loadMifDocument } from "../document/load-document.js";
import { serializeMifDocument } from "../serialization/json.js";
import { validateMifDocument } from "../validation/document-validator.js";
import { assert, assertEqual } from "./assert.js";

let i=0;
const note=(pitch:number, start:number): ObservedMusicalEvent => ({
  id: `note-${++i}`, entityType: "mif:ObservedMusicalEvent", pitch, velocity: 80,
  sourceRef: { id: "source", entityType: "mif:Source" }, temporalExtent: temporalExtent(start,start+.25)
});
const a = [note(60,0),note(62,.5),note(64,1),note(67,2),note(70,4),note(71,4.1)];
const b = [note(60,4),note(64,4.5),note(67,5),note(70,5.5),note(71,6)];
const value = compareSequenceMaterial(a,b);
assertEqual(value.referenceNoteCount,4,"exclude simultaneous and future reference notes");
assertEqual(value.targetNoteCount,5,"target-count denominator");
assertEqual(value.pitchLcsLength,3,"noncontiguous pitch match");
assertEqual(value.pitchLcsCoverage,.6,"directed target coverage");
assertEqual(value.pitchContiguousCoverage,.4,"longest contiguous pitch match");
assertEqual(compareSequenceMaterial([note(75,4)],b).pitchLcsCoverage,null,"no available reference is not a zero");
assertEqual(compareSequenceMaterial([note(75,0)],b).pitchLcsCoverage,0,"real mismatch is zero");
const transposed = compareSequenceMaterial([note(60,0),note(62,1),note(65,2)],[note(67,4),note(69,5),note(72,6)]);
assertEqual(transposed.pitchLcsLength,0,"exact pitch comparison not transposition invariant");
assertEqual(transposed.intervalLcsCoverage,1,"relative intervals detect transposition");
assertEqual(compareSequenceMaterial([note(60,0)],[note(60,1)]).intervalLcsCoverage,null,"single note has no interval");
assertEqual(lcsAndLongestRun(Array(3000).fill(60),Array(2000).fill(60)),null,"bounded quadratic workload");
assertEqual(compareSequenceMaterial([note(64,0),note(60,0)],[note(60,1),note(64,1)]).pitchLcsCoverage,1,"simultaneous attacks deterministically ordered");

const overlaps = crossActorOnsets([
  {participantId:"p",participantLabel:"P",events:[note(60,0),note(61,.2),note(63,1)]},
  {participantId:"c",participantLabel:"C",events:[note(64,.1),note(65,1)]}
]);
assertEqual(overlaps.length,2,"opposite-direction held-note attack observations; simultaneous onsets excluded");
assertEqual(overlaps[0]?.enteringParticipantId,"c","C attacks while P held");
assertEqual(overlaps[1]?.enteringParticipantId,"p","P attacks while C held");
assertEqual(overlaps[1]?.ownNotesAlreadyHeld,true,"ongoing own activity preserved");
const spaced = Array.from({length:10},(_,j)=>note(60,j*10));
const dense = Array.from({length:15},(_,j)=>note(62,100+j*1.5));
const candidate = assessOnsetRegime("p","Player",[...spaced,...dense],true);
assertEqual(candidate.status,"candidate","sustained change in distinct onset spacing");
assertEqual(candidate.before?.onsetCount,10,"first phase");
assertEqual(candidate.after?.onsetCount,15,"second phase");
assertEqual(candidate.before?.medianIoiSeconds,10,"before median");
assertEqual(candidate.after?.medianIoiSeconds,1.5,"after median");
assertEqual(candidate.boundaryEventIds?.length,2,"boundary note evidence");
assertEqual(assessOnsetRegime("p","Player",spaced,true).status,"insufficient-data","abstain on small sample");
assertEqual(assessOnsetRegime("p","Player",[...spaced,...dense],false).status,"not-applicable","not on synthetic archive timeline");
assertEqual(assessOnsetRegime("p","Player",Array.from({length:30},(_,j)=>note(60,j*2)),true).status,"no-clear-transition","unchanging timing is no transition");

for (const seconds of [-1,NaN,Infinity]) {
  let rejected=false; try { phraseGapConfiguration(seconds,"explicit"); } catch { rejected=true; }
  assert(rejected,"invalid phrase gap rejected");
}
let mismatchRejected=false;
try { phraseGapConfiguration(1.5,"methodDefault"); } catch { mismatchRejected=true; }
assert(mismatchRejected,"non-default gap cannot claim method default");
const ids = new SequentialIdFactory("investigation-next");
const now=()=> "2026-12-18T11:00:00.000Z";
const imported=new TwoTrackMidiAdapter().import({resource:{name:"fixture.mid",bytes:segmentedInteractionFixture()}},{idFactory:ids,now});
const output=runReconstructedAnalysisPipeline({importResult:imported,idFactory:ids,now,participantResolver:continuatorParticipantResolver,
  silenceThresholdSeconds:1,phraseGap:phraseGapConfiguration(1.7,"experimentConfiguration")});
assertEqual(output.viewModel.phraseGap?.seconds,1.7,"phrase gap exposed separately");
const gapParameter=output.document.provenance.parameterSets.flatMap(s=>s.values).find(p=>p.name==="phraseGapSeconds");
assertEqual(gapParameter?.origin,"experimentConfiguration","experiment provenance");
assertEqual(output.document.provenance.parameterSets.flatMap(s=>s.values).find(p=>p.name==="silenceThresholdSeconds")?.value,1,"segmentation independent");
assertEqual(output.analysis.pairRecords.filter(r=>r.pair.pairingKind==="self").length,2,"both actors compared with past own contribution");
for(const record of output.analysis.pairRecords.filter(r=>r.pair.pairingKind==="self")){
  assertEqual(record.pair.target.participantId,record.pair.reference.participantId,"same actor");
  assertEqual(record.pair.target.participantTurn,2,"first contribution has no self comparison");
  assert(record.scalarResults.pitchLcsCoverage,"persisted LCS result");
}
assertEqual(output.viewModel.sections.filter(s=>s.id.startsWith("interaction-self-")).length,2,"per-actor self comparison sections");
assertEqual(output.viewModel.onsetRegimes?.length,2,"per actor continuous timing assessment");
assert(validateMifDocument(output.document).valid,"extended MIF document validates");
const loaded=loadMifDocument(serializeMifDocument(output.document)).document;
const refreshed=buildSessionMetricsViewModel(loaded,projectPersistedSessionAnalysis(loaded).analysis,now());
assertEqual(JSON.stringify(refreshed),JSON.stringify(output.viewModel),"persisted analysis and view reproducible");
console.log("investigation-next-test: PASS");
