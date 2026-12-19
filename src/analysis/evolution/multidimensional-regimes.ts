import type { MifDocument } from "../../document/model.js";
import type { ObservedMusicalEvent } from "../../observation/model.js";
import { continuousSessionEvents } from "../services/continuous-events.js";

export const MULTI_REGIME_RULE = Object.freeze({
  version: "0.1.0", minimumOnsetsPerPhase: 6, maximumOnsets: 512,
  minimumAxes: 2, minimumDirectionalFraction: .70, minimumDispersionReduction: .25,
  minimumIoiRatio: 2.5, minimumPitchShift: 5, minimumVelocityShift: 12, minimumDurationRatio: 2, minimumChordSizeShift: 1
});
type Axis = "ioi" | "pitch" | "velocity" | "duration" | "chordSize";
export interface RegimeAxisEvidence {
  readonly axis: Axis; readonly unit:string; readonly beforeMedian:number; readonly afterMedian:number;
  readonly effect:number; readonly effectKind:"ratio"|"difference";
  readonly directionalFraction:number; readonly dispersionReduction:number;
}
export interface MultiRegimeAssessment {
  readonly participantId:string; readonly participantLabel:string; readonly onsetCount:number;
  readonly rule:typeof MULTI_REGIME_RULE;
  readonly status:"candidate"|"no-clear-transition"|"insufficient-data"|"not-applicable";
  readonly reason:string;
  readonly boundary?: { readonly beforeSeconds:number; readonly afterSeconds:number; readonly beforeCount:number; readonly afterCount:number; readonly boundaryEventIds:readonly string[]; readonly beforeEventIds:readonly string[]; readonly afterEventIds:readonly string[] };
  readonly axes?:readonly RegimeAxisEvidence[];
}
const median = (values:readonly number[]):number => {
  const a=[...values].sort((x,y)=>x-y), mid=Math.floor(a.length/2);
  return a.length%2 ? a[mid]! : (a[mid-1]!+a[mid]!)/2;
};
const l1 = (values:readonly number[]):number => {
  const m=median(values); return values.reduce((sum,v)=>sum+Math.abs(v-m),0);
};
function evaluate(axis:Axis, unit:string, before:number[], after:number[], min:number, ratio:boolean):RegimeAxisEvidence | undefined {
  if (before.length<5 || after.length<5) return;
  const a=median(before), b=median(after);
  const effect=ratio ? Math.max(a,b)/Math.min(a,b) : Math.abs(a-b);
  if (!Number.isFinite(effect) || effect<min || a===b) return;
  const direction=Math.sign(a-b);
  const fraction=Math.min(before.filter(v=>direction*(v-b)>0).length/before.length,
    after.filter(v=>direction*(a-v)>0).length/after.length);
  if (fraction<MULTI_REGIME_RULE.minimumDirectionalFraction) return;
  const left=ratio?before.map(Math.log):before, right=ratio?after.map(Math.log):after;
  const cost=l1([...left,...right]);
  const reduction=cost>0?1-(l1(left)+l1(right))/cost:0;
  if (reduction<MULTI_REGIME_RULE.minimumDispersionReduction) return;
  return {axis,unit,beforeMedian:a,afterMedian:b,effect,effectKind:ratio?"ratio":"difference",directionalFraction:fraction,dispersionReduction:reduction};
}

/** At most one exploratory common boundary; axes are descriptive, not independent clinical evidence. */
export function assessMultiRegime(participantId:string,participantLabel:string,events:readonly ObservedMusicalEvent[],continuous:boolean):MultiRegimeAssessment {
  const grouped = new Map<number,ObservedMusicalEvent[]>();
  for (const e of new Map(events.map(event=>[event.id,event])).values()) {
    const t=e.temporalExtent.startSeconds;
    if (!Number.isFinite(t)) continue;
    const group=grouped.get(t) ?? []; group.push(e); grouped.set(t,group);
  }
  const points=[...grouped].sort((a,b)=>a[0]-b[0]).map(([time,notes])=>{
    const durations=notes.map(e=>e.temporalExtent.endSeconds-e.temporalExtent.startSeconds).filter(d=>d>0 && Number.isFinite(d));
    return {time,ids:notes.map(e=>e.id),pitch:median(notes.map(e=>e.pitch)),velocity:median(notes.map(e=>e.velocity)),duration:durations.length?median(durations):null,chordSize:notes.length};
  });
  const rule=MULTI_REGIME_RULE, base={participantId,participantLabel,onsetCount:points.length,rule};
  if (!continuous) return {...base,status:"not-applicable",reason:"Actual continuous-session timing is not attested."};
  const min=rule.minimumOnsetsPerPhase;
  if (points.length<2*min || points.length>rule.maximumOnsets) return {...base,status:"insufficient-data",reason:`Requires ${2*min}–${rule.maximumOnsets} distinct onsets.`};
  const iois=points.slice(1).map((p,i)=>p.time-points[i]!.time);
  let best:{split:number; axes:RegimeAxisEvidence[]; score:number}|undefined;
  for (let split=min;split<=points.length-min;split++) {
    const left=points.slice(0,split), right=points.slice(split);
    const axes = [
      evaluate("ioi","s",iois.slice(0,split-1),iois.slice(split),rule.minimumIoiRatio,true),
      evaluate("pitch","MIDI pitch",left.map(p=>p.pitch),right.map(p=>p.pitch),rule.minimumPitchShift,false),
      evaluate("velocity","MIDI velocity",left.map(p=>p.velocity),right.map(p=>p.velocity),rule.minimumVelocityShift,false),
      evaluate("duration","s",left.flatMap(p=>p.duration===null?[]:[p.duration]),right.flatMap(p=>p.duration===null?[]:[p.duration]),rule.minimumDurationRatio,true),
      evaluate("chordSize","notes/onset",left.map(p=>p.chordSize),right.map(p=>p.chordSize),rule.minimumChordSizeShift,false)
    ].filter((v):v is RegimeAxisEvidence=>v!==undefined);
    if (axes.length<rule.minimumAxes) continue;
    const score=axes.reduce((sum,axis)=>sum+axis.dispersionReduction,0)/axes.length;
    if (!best || axes.length>best.axes.length || (axes.length===best.axes.length && score>best.score)) best={split,axes,score};
  }
  if (!best) return {...base,status:"no-clear-transition",reason:"No common split satisfies the provisional criteria on at least two dimensions."};
  const left=points.slice(0,best.split),right=points.slice(best.split);
  return {...base,status:"candidate", reason:"Retrospective candidate; axes may be correlated. Neither a cause nor a clinical interpretation is inferred.",
    axes:best.axes,boundary:{beforeSeconds:left[left.length-1]!.time,afterSeconds:right[0]!.time,beforeCount:left.length,afterCount:right.length,
      boundaryEventIds:[...left[left.length-1]!.ids,...right[0]!.ids],beforeEventIds:left.flatMap(p=>p.ids),afterEventIds:right.flatMap(p=>p.ids)}};
}
export function projectMultiRegimes(document:MifDocument,sessionId:string):readonly MultiRegimeAssessment[] {
  const {continuous,actors}=continuousSessionEvents(document,sessionId);
  return actors.map(actor=>assessMultiRegime(actor.participantId,actor.participantLabel,actor.events,continuous));
}
