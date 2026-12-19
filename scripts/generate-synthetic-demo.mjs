// Generate an entirely synthetic, independent MIDI example for the MIF interface figures.
// Usage: node scripts/generate-synthetic-demo.mjs /path/to/MIF /path/to/demo/workspace/sessions
// Requires MIF PoC 2 built with npm run build. Does not access any patient trace.
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const [repo,root] = process.argv.slice(2);
if (!repo || !root) throw new Error('Usage: node mif_figure_demo.mjs <built MIF repo> <workspace sessions root>');
const load = name => import(pathToFileURL(resolve(repo, 'dist', name)).href);
const {note,trackName,tempo,standardMidiFile} = await load('examples/synthetic-midi.js');
const {analyseAndArchiveWorkspaceSession} = await load('workspace/session-workspace.js');
const p = [[60,64],[62,65,67],[60,64,67],[60,62,64,67],
  [67,69,72,74,76,72],[69,72,74,76,77,79,76],[60,64,67,69,72,76,79,72],[60,62,64,65,67,69,71,72,76]];
const c = [[60,64,67],[60,64,67],[62,65,69],[67,69,72,74,76],
  [69,72,76,77,79],[62,65,69,72,74,77],[60,62,64,67,72,76],[60,64,67,72,76]];
const tracks=[{events:[tempo(0,500000)]},{events:[trackName(0,'Player')]},{events:[trackName(0,'Continuator')]}];
const tick = sec => Math.round(sec*960);
for(let i=0;i<p.length;i++) {
  for(let j=0;j<p[i].length;j++){
    const t=i*7+j*(i<4?.43:.34);
    tracks[1].events.push(...note(0,p[i][j],i<4?70+j*3:86+j*2,tick(t),tick(t+(i<4?.36:.23))));
  }
  for(let j=0;j<c[i].length;j++){
    const t=i*7+3.6+j*.29;
    const end=i===3&&j===c[i].length-1?28.45:t+.25;
    tracks[2].events.push(...note(1,c[i][j],76+j*2,tick(t),tick(end)));
  }
}
const midi=standardMidiFile(1,480,tracks);
const result=await analyseAndArchiveWorkspaceSession({
  mode:'two-track',sessionName:'Synthetic demonstration', profile:'continuator',silenceThresholdSeconds:1,
  files:[{name:'synthetic-mif-demo.mid',bytes:midi}],
  trackMappings:[{trackIndex:1,sourceKind:'humanInput',label:'Player',producerKey:'reviewed:instance:1'},
    {trackIndex:2,sourceKind:'generatedOutput',label:'Continuator',producerKey:'reviewed:instance:2'}]
},resolve(root),()=>new Date().toISOString());
console.log(JSON.stringify({directory:result.sessionDirectoryPath, name:result.sessionDirectoryName, summary:result.summary,
  sections:result.viewModel.sections.map(s=>({id:s.id,title:s.title,charts:s.charts.map(c=>[c.metricKey,c.title,c.y])}))},null,2));
