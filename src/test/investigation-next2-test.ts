import { temporalExtent } from "../core/model.js";
import type { ObservedMusicalEvent } from "../observation/model.js";
import { compareReferenceWindows, type ReferenceContribution } from "../analysis/services/reference-windows.js";
import { assessMultiRegime } from "../analysis/evolution/multidimensional-regimes.js";
import { assert, assertEqual } from "./assert.js";
import { analyseWorkspaceSession } from "../workspace/session-workspace.js";
import { segmentedInteractionFixture } from "../examples/synthetic-midi.js";

let n=0;
function note(pitch:number,t:number,velocity=80,d=.25):ObservedMusicalEvent {
  return {id:`n${++n}`,entityType:"mif:ObservedMusicalEvent",pitch,velocity,
    temporalExtent:temporalExtent(t,t+d),sourceRef:{id:"s",entityType:"mif:Source"}};
}
const p=[{participantId:"a",participantLabel:"Player"},{participantId:"b",participantLabel:"Player"}];
const contribution=(id:string,actor:string,order:number,events:ObservedMusicalEvent[]):ReferenceContribution=>({sequenceId:id,participantId:actor,order,events});
const excludedSimultaneous=note(65,20),excludedFuture=note(67,21);
const seqs=[
  contribution("a0","a",1,[note(60,0),note(62,1)]),
  contribution("b0","b",2,[note(60,2)]),
  contribution("a1","a",3,[note(64,15),excludedSimultaneous,excludedFuture]),
  contribution("a2","a",4,[note(60,20),note(62,22),note(64,24),note(65,25)])
];
const r=compareReferenceWindows(seqs,p,true);
const row=(ref:string,window:string)=>r.rows.find(item=>item.targetSequenceId==="a2"&&item.referenceParticipantId===ref&&item.windowId===window)!;
assertEqual(r.rows.length,40,"all target contributions x specific reference actors x 5 windows");
assertEqual(row("a","last-1").referenceNoteCount,1,"ongoing reference is cut before target attack");
assertEqual(row("a","last-3").referenceNoteCount,3,"multiple past contributions included");
assertEqual(row("a","last-3").pitchLcsCoverage,.75,"ordered match across history");
assertEqual(row("a","last-3").bestWithinContributionCoverage,.5,"no artificial cross-boundary contiguous match");
assertEqual(row("a","last-3").referenceEventIds.includes(excludedSimultaneous.id),false,"simultaneous attack excluded");
assertEqual(row("a","last-3").referenceEventIds.includes(excludedFuture.id),false,"future attack excluded");
assertEqual(row("a","seconds-10").referenceNoteCount,1,"time window excludes older material");
assertEqual(row("a","seconds-30").referenceNoteCount,3,"longer time window includes oldest history");
assertEqual(row("b","last-3").referenceNoteCount,1,"other producer with same label stays separate");
assertEqual(r.rows.find(x=>x.targetSequenceId==="a0")?.status,"no-prior-material","first contribution lacks reference");
const archived=compareReferenceWindows(seqs,p,false);
assertEqual(archived.rows.length,24,"archive has contribution-order windows only");
assertEqual(archived.rows.find(x=>x.targetSequenceId==="a2"&&x.referenceParticipantId==="a"&&x.windowId==="last-1")?.referenceNoteCount,3,"archive uses contribution order, not synthetic seconds");
const oversized=compareReferenceWindows(Array.from({length:251},(_,i)=>contribution(`x${i}`,"a",i,[note(60,i)])),p,true);
assertEqual(oversized.status,"row-limit","size refusal explicit");
const costly=compareReferenceWindows([contribution("old","a",1,Array.from({length:2100},(_,i)=>note(60,i/1000))),
  contribution("new","b",2,Array.from({length:2100},(_,i)=>note(60,20+i/1000)))],p,true);
assertEqual(costly.rows.find(x=>x.targetSequenceId==="new"&&x.referenceParticipantId==="a")?.status,"comparison-budget","quadratic comparison limit");
assertEqual(costly.rows.find(x=>x.targetSequenceId==="new"&&x.referenceParticipantId==="a")?.chromaCosine,1,"chroma still available despite pitch LCS budget");

const left=Array.from({length:10},(_,i)=>note(60,i*10,50,.25));
const right=Array.from({length:15},(_,i)=>note(72,100+i*1.5,90,.75));
const regime=assessMultiRegime("a","Player",[...left,...right],true);
assertEqual(regime.status,"candidate","joint sustained change");
assertEqual(regime.axes?.length,4,"four dimensions shift");
assertEqual(regime.boundary?.beforeCount,10,"locates boundary");
assertEqual(regime.boundary?.afterCount,15,"locates boundary");
assertEqual(regime.boundary?.boundaryEventIds.length,2,"boundary evidence");
assertEqual(assessMultiRegime("a","Player",[...left,...Array.from({length:15},(_,i)=>note(60,100+i*1.5,50,.25))],true).status,"no-clear-transition","timing alone insufficient");
assertEqual(assessMultiRegime("a","Player",[...left,...right],false).status,"not-applicable","archive abstention");
assertEqual(assessMultiRegime("a","Player",left,true).status,"insufficient-data","small sample abstention");
const now=()=> "2026-12-19T11:00:00.000Z";
const request={mode:"two-track" as const,sessionName:"same-label-instances",profile:"continuator" as const,silenceThresholdSeconds:1,
  files:[{name:"synthetic.mid",bytes:segmentedInteractionFixture()}],
  trackMappings:[{trackIndex:1,sourceKind:"humanInput" as const,label:"Player",producerKey:"reviewed:instance:1"},
    {trackIndex:2,sourceKind:"humanInput" as const,label:"Player",producerKey:"reviewed:instance:2"}]};
const output=analyseWorkspaceSession(request,`/tmp/mif-next2-${Date.now()}`,now);
assertEqual(output.summary.participants,2,"same role and label, distinct identity");
assert(output.viewModel.referenceWindows?.rows.length,"new reference projection generated");
assertEqual(output.viewModel.multidimensionalRegimes?.length,2,"new regime projection generated");
let conflict=false;
try {analyseWorkspaceSession({...request,trackMappings:[request.trackMappings[0]!,{...request.trackMappings[1]!,producerKey:"reviewed:instance:1",label:"Conflicting label"}]},`/tmp/mif-next2-conflict-${Date.now()}`,now);}catch(e){conflict=String(e).includes("Conflicting role or label");}
assert(conflict,"reject inconsistent declaration on API path");
console.log("investigation-next2-test: PASS");
