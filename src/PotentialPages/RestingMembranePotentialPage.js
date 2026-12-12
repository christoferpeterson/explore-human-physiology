import React, { useEffect, useState } from 'react';
import { Alert, Badge, Button, Card, Col, Form, Row, Table } from 'react-bootstrap';
import { Link } from 'react-router-dom';
import RangeSlider from 'react-bootstrap-range-slider';
import 'react-bootstrap-range-slider/dist/react-bootstrap-range-slider.css';
import MathJax from 'react-mathjax';

// MODEL START: pure functions, independent of React.
export const IONS = [
    { id: 'potassium', label: 'Potassium', symbol: 'K⁺', z: 1, color: '#198754' },
    { id: 'sodium', label: 'Sodium', symbol: 'Na⁺', z: 1, color: '#007bff' },
    { id: 'chloride', label: 'Chloride', symbol: 'Cl⁻', z: -1, color: '#9333ad' }
];
const ion = (outside, inside, permeability) => ({ outside, inside, permeability });
export const DEFAULTS = { temperature: 37, potassium: ion(4.5,140,1), sodium: ion(145,12,.04), chloride: ion(110,10,.1) };
export function cloneSettings(s) {
    return { ...s, ...IONS.reduce((acc,i)=>({...acc,[i.id]:{...s[i.id]}}),{}) };
}
const scenario = (id, label, description, overrides = {}) => ({ id, label, description, settings: {...DEFAULTS,...overrides} });
export const PRESETS = [
    scenario('neuron','Resting neuron','Illustrative mammalian neuron. Potassium permeability dominates, with a small sodium leak.'),
    scenario('hyper','Hyperkalemia','Raised extracellular potassium reduces its outward chemical gradient and depolarizes the membrane. This is not a prediction of firing or arrhythmia risk.',{potassium:ion(7,140,1)}),
    scenario('hypo','Hypokalemia','Lower extracellular potassium makes its equilibrium potential more negative. With fixed permeabilities the membrane hyperpolarizes.',{potassium:ion(2.5,140,1)}),
    scenario('sodium','Increased Na⁺ leak','Increasing sodium permeability shifts voltage toward the sodium equilibrium potential. A steady-state thought experiment, not an action potential.',{sodium:ion(145,12,.5)}),
    scenario('muscle','Skeletal muscle','High chloride permeability and a low intracellular chloride concentration stabilize a negative muscle resting potential.',{potassium:ion(4.5,150,1),sodium:ion(145,12,.02),chloride:ion(116,4.2,5)}),
    scenario('immature','High intracellular Cl⁻','An illustrative immature-neuron-like chloride gradient. Increased chloride permeability can pull the voltage toward a more positive chloride equilibrium potential.',{chloride:ion(110,30,1)}),
    scenario('ischemia','Gradient failure','Hypothetical advanced loss of ionic gradients during ATP depletion: potassium accumulates outside and sodium accumulates inside. Not a time-course model.',{potassium:ion(15,90,1),sodium:ion(120,45,.08),chloride:ion(100,35,.2)}),
    scenario('konly','K⁺-selective membrane','With sodium and chloride pathways closed, the Goldman equation reduces to the potassium Nernst potential.',{sodium:ion(145,12,0),chloride:ion(110,10,0)}),
    scenario('squid','Squid axon (illustrative)','Classic high-salinity preparation at an illustrative 20 °C; not a human cell.',{temperature:20,potassium:ion(20,400,1),sodium:ion(440,50,.04),chloride:ion(540,40,.1)}),
    scenario('red','Red blood cell (illustrative)','A relatively depolarized, chloride-permeable non-excitable cell. Simplified gradients and permeabilities, not a calibrated RBC model.',{potassium:ion(4.5,140,.01),sodium:ion(145,11,.001),chloride:ion(116,80,1)})
];
const R=8.31446261815324, F=96485.33212;
export function nernst(outside,inside,z,temperature=37) {
    if (![outside,inside,temperature,z].every(Number.isFinite)||outside<=0||inside<=0||temperature<=-273.15||![-1,1].includes(z)) return null;
    return 1000*R*(temperature+273.15)/F/z*Math.log(outside/inside);
}
export function calculateMembrane(s) {
    const rows=IONS.map(i=>{
        const a=s[i.id];
        return {...i,...a,e:nernst(a.outside,a.inside,i.z,s.temperature)};
    });
    if(rows.some(i=>i.e===null||!Number.isFinite(i.permeability)||i.permeability<0)) return {vm:null,rows:[]};
    const numerator=rows.reduce((sum,i)=>sum+i.permeability*(i.z===1?i.outside:i.inside),0);
    const denominator=rows.reduce((sum,i)=>sum+i.permeability*(i.z===1?i.inside:i.outside),0);
    const vm=numerator>0&&denominator>0?1000*R*(s.temperature+273.15)/F*Math.log(numerator/denominator):null;
    return {vm,rows:rows.map(i=>{
        const driving=vm===null?null:vm-i.e;
        const movement=vm===null?'undefined':i.permeability===0?'blocked':Math.abs(driving)<.05?'balanced':driving*i.z>0?'outward':'inward';
        return {...i,driving,movement};
    })};
}
export function potassiumCurve(s) {
    return Array.from({length:121},(_,i)=>{
        const k=.5+i*(Math.max(20,Math.ceil(s.potassium.outside/5)*5)-.5)/120;
        return {k,vm:calculateMembrane({...s,potassium:{...s.potassium,outside:k}}).vm,ek:nernst(k,s.potassium.inside,1,s.temperature)};
    });
}
export function matchingPreset(s) {
    return PRESETS.find(p=>p.settings.temperature===s.temperature&&IONS.every(i=>['inside','outside','permeability'].every(k=>p.settings[i.id][k]===s[i.id][k])));
}
// MODEL END

const fmt=(v,d=1)=>v===null||!Number.isFinite(v)?'—':v.toFixed(d);
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const round=v=>Number(v.toFixed(6));

// Compact decimal-aware control. Numeric entry commits on blur or Enter.
function Control({id,label,value,min,max,step,onChange,log=false,disabled=false}) {
    const [draft,setDraft]=useState(String(value));
    useEffect(()=>setDraft(String(value)),[value]);
    const commit=v=>{
        if(disabled)return;
        if(!Number.isFinite(v)){setDraft(String(value));return;}
        const next=round(clamp(v,min,max));
        setDraft(String(next));onChange(next);
    };
    const slide=e=>{const v=Number(e.target.value);commit(log?10**v:v);};
    return <Form.Group className="mb-2">
        <div className="d-flex align-items-center justify-content-between">
            <Form.Label htmlFor={id+'-number'} className="small font-weight-bold mb-0 mr-2">{label}</Form.Label>
            <Form.Control id={id+'-number'} size="sm" type="number" value={draft} min={disabled?0:min} max={max} step="any" disabled={disabled} style={{width:'5.5rem',flexShrink:0}} onChange={e=>{const text=e.target.value;setDraft(text);}} onBlur={()=>commit(draft.trim()===''?NaN:Number(draft))} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur();}}}/>
        </div>
        <RangeSlider id={id+'-slider'} aria-label={label} value={log?Math.log10(Math.max(min,value)):value} min={log?Math.log10(min):min} max={log?Math.log10(max):max} step={log ? .01 : step} disabled={disabled} tooltip="off" onChange={slide}/>
    </Form.Group>;
}

function VoltageMap({result}) {
    const values=[0,-70,...result.rows.map(r=>r.e),...(result.vm===null?[]:[result.vm])];
    const lo=Math.min(-120,Math.floor(Math.min(...values)/20)*20),hi=Math.max(80,Math.ceil(Math.max(...values)/20)*20);
    const x=v=>83+(v-lo)/(hi-lo)*330;
    const ticks=Array.from({length:Math.round((hi-lo)/20)+1},(_,i)=>lo+i*20).filter((_,i)=>i%Math.max(1,Math.ceil((hi-lo)/200))===0);
    const lanes=[...result.rows.map(r=>({label:'E '+r.symbol,value:r.e,color:r.color})),{label:'Vₘ',value:result.vm,color:'#212529'}];
    return <svg role="img" aria-label="Individual ion equilibrium potentials and calculated membrane voltage" viewBox="0 0 440 178" width="100%">
        {ticks.map(t=><g key={t}><line x1={x(t)} x2={x(t)} y1="10" y2="137" stroke="#dee2e6" strokeDasharray="3 3"/><text x={x(t)} y="153" fontSize="10" textAnchor="middle" fill="#495057">{t}</text></g>)}
        {lanes.map((r,i)=><g key={r.label}><text x="6" y={25+i*31} fill={r.color} fontSize="12" fontWeight="bold">{r.label}</text><line x1="83" x2="413" y1={21+i*31} y2={21+i*31} stroke="#e9ecef" strokeWidth="4"/>{r.value!==null&&<><circle cx={x(r.value)} cy={21+i*31} r={i===3?6:5} fill={r.color}/><text x={x(r.value)>365?x(r.value)-9:x(r.value)+9} y={25+i*31} fontSize="11" textAnchor={x(r.value)>365?'end':'start'} fill={r.color}>{fmt(r.value)}</text></>}</g>)}
        <text x="248" y="171" fontSize="11" textAnchor="middle" fill="#495057">Potential (mV, inside relative to outside)</text>
    </svg>;
}
function Membrane({result}) {
    return <svg role="img" aria-label="Membrane with concentrations and passive ion movement directions" viewBox="0 0 440 218" width="100%">
        <rect x="2" y="2" width="436" height="90" rx="5" fill="#edf6ff"/><rect x="2" y="122" width="436" height="94" rx="5" fill="#f5f0fa"/>
        <text x="12" y="19" fill="#495057" fontSize="11" fontWeight="bold">Extracellular fluid · mM</text><text x="12" y="140" fill="#495057" fontSize="11" fontWeight="bold">Intracellular fluid · mM</text>
        <rect x="2" y="94" width="436" height="26" fill="#e1c28c" opacity=".55"/>
        {Array.from({length:28},(_,i)=><g key={i}><circle cx={9+i*15.6} cy="96" r="4" fill="#bd9c64"/><circle cx={9+i*15.6} cy="118" r="4" fill="#bd9c64"/></g>)}
        {result.rows.map((r,i)=>{const x=79+i*140;const out=r.movement==='outward',inside=r.movement==='inward';const open=r.permeability>0;return <g key={r.id}>
            <text x={x} y="39" textAnchor="middle" fill={r.color} fontWeight="bold" fontSize="13">{r.symbol}</text><text x={x} y="58" textAnchor="middle" fill={r.color} fontSize="15">{r.outside}</text>
            <rect x={x-12} y="86" width="24" height="42" rx="5" fill={r.color} opacity=".25" stroke={r.color}/><rect x={x-3} y="87" width="6" height="40" fill={open?'white':r.color}/>
            {(out||inside)&&<path d={out?`M${x} 130 V70 m-6 8 l6 -8 l6 8`:`M${x} 70 V130 m-6 -8 l6 8 l6 -8`} stroke={r.color} strokeWidth="2.6" fill="none"/>}
            {!out&&!inside&&<text x={x} y="111" fontSize="15" textAnchor="middle" fill={r.color}>{open?'↔':'×'}</text>}
            <text x={x} y="161" textAnchor="middle" fill={r.color} fontSize="15" fontWeight="bold">{r.inside}</text><text x={x} y="180" textAnchor="middle" fontSize="11" fill="#495057">{r.movement==='balanced'?'No net movement':r.movement==='blocked'?'Closed pathway':r.movement==='undefined'?'Not defined':r.movement==='outward'?'Net outward':'Net inward'}</text>
            <text x={x} y="196" textAnchor="middle" fontSize="10" fill="#495057">P = {Number(r.permeability.toPrecision(3))}</text>
        </g>;})}
    </svg>;
}
function PotassiumGraph({settings,result}) {
    const data=potassiumCurve(settings), valid=data.filter(p=>p.vm!==null);
    const all=[...data.map(p=>p.ek),...valid.map(p=>p.vm),...(result.vm===null?[]:[result.vm]),...result.rows.filter(r=>r.id==='potassium').map(r=>r.e)];
    const lo=Math.min(-100,Math.floor(Math.min(...all)/20)*20),hi=Math.max(-20,Math.ceil(Math.max(...all)/20)*20);
    const maxK=Math.max(20,Math.ceil(settings.potassium.outside/5)*5),x=k=>48+(k-.5)/(maxK-.5)*365,y=v=>15+(hi-v)/(hi-lo)*146;
    const ticks=Array.from({length:Math.round((hi-lo)/20)+1},(_,i)=>lo+i*20).filter((_,i)=>i%Math.max(1,Math.ceil((hi-lo)/120))===0);
    const path=(list,key)=>list.map((p,i)=>`${i?'L':'M'}${x(p.k).toFixed(2)} ${y(p[key]).toFixed(2)}`).join(' ');
    return <svg role="img" aria-label="Potassium concentration versus equilibrium and membrane potentials" viewBox="0 0 440 207" width="100%">
        {ticks.map(t=><g key={t}><line x1="48" x2="413" y1={y(t)} y2={y(t)} stroke="#dee2e6" strokeDasharray="3 3"/><text x="40" y={y(t)+4} textAnchor="end" fontSize="10" fill="#495057">{t}</text></g>)}
        {[.5,5,10,15,20,...(maxK>20?[maxK]:[])].map(t=><text key={t} x={x(t)} y="177" textAnchor="middle" fontSize="10" fill="#495057">{t}</text>)}
        <rect x={x(3.5)} y="15" width={x(5)-x(3.5)} height="146" fill="#198754" opacity=".1"/>
        <path d="M48 15 V161 H413" fill="none" stroke="#6c757d"/>
        <path d={path(data,'ek')} fill="none" stroke="#198754" strokeWidth="2" strokeDasharray="5 4"/>
        {valid.length>0&&<path d={path(valid,'vm')} fill="none" stroke="#212529" strokeWidth="2.5"/>}
        {result.vm!==null&&<><line x1={x(settings.potassium.outside)} x2={x(settings.potassium.outside)} y1="15" y2="161" stroke="#007bff" strokeDasharray="3 3"/><circle cx={x(settings.potassium.outside)} cy={y(result.vm)} r="5" fill="#007bff" stroke="white"/></>}
        <text x="230" y="198" textAnchor="middle" fontSize="11" fill="#495057">Extracellular K⁺ (mM)</text><text transform="translate(12 90) rotate(-90)" textAnchor="middle" fontSize="10" fill="#495057">Potential (mV)</text>
    </svg>;
}
function History({vm}) {
    const [running,setRunning]=useState(true),[samples,setSamples]=useState([]);
    // Track the latest calculated value without restarting the sampling clock.
    const latest=React.useRef(vm);
    useEffect(()=>{latest.current=vm;},[vm]);
    useEffect(()=>{if(!running)return undefined;const id=setInterval(()=>setSamples(prev=>[...prev,latest.current].slice(-60)),200);return ()=>clearInterval(id);},[running]);
    const valid=samples.filter(v=>v!==null),lo=Math.min(-120,...valid),hi=Math.max(80,...valid);
    const y=v=>12+(hi-v)/(hi-lo)*100;
    let pen=false;const d=samples.map((v,i)=>{if(v===null){pen=false;return '';}const cmd=pen?'L':'M';pen=true;return `${cmd}${40+(60-samples.length+i)*6.2} ${y(v)}`;}).join(' ');
    return <><svg role="img" aria-label="Rolling history of calculated equilibrium voltage" viewBox="0 0 430 147" width="100%">
        {[lo,-70,0,hi].map((v,i)=><g key={i}><line x1="40" x2="406" y1={y(v)} y2={y(v)} stroke="#dee2e6" strokeDasharray="3 3"/><text x="33" y={y(v)+3} textAnchor="end" fontSize="10">{fmt(v,0)}</text></g>)}<path d="M40 12 V112 H406" stroke="#6c757d" fill="none"/><path d={d} stroke="#007bff" strokeWidth="2.5" fill="none"/>
        <text x="40" y="127" fontSize="10">−11.8 s</text><text x="406" y="127" textAnchor="end" fontSize="10">Latest sample</text><text x="223" y="142" textAnchor="middle" fontSize="10">Recorded samples · 0.2 s apart</text>
    </svg><Button size="sm" type="button" variant={running?'outline-danger':'outline-success'} className="mr-2" onClick={()=>setRunning(v=>!v)}>{running?'Pause recording':'Resume recording'}</Button><Button size="sm" type="button" variant="outline-secondary" onClick={()=>setSamples([])}>Clear history</Button><p className="small text-muted mt-2 mb-0">Records changes to the calculated steady-state voltage; it does not simulate membrane charging, real-time ion transport or action potentials. Paused time is omitted.</p></>;
}

const VIEWS = [
    {id:'membrane',label:'Membrane'},
    {id:'potentials',label:'Voltages'},
    {id:'potassium',label:'K⁺ curve'},
    {id:'history',label:'History'},
    {id:'details',label:'Details'}
];
const PRESET_ION = {hyper:'potassium',hypo:'potassium',sodium:'sodium',immature:'chloride',muscle:'chloride'};

export default function RestingMembranePotentialPage() {
    const [s,setS]=useState(()=>cloneSettings(DEFAULTS));
    const [selectedIon,setSelectedIon]=useState('potassium');
    const [view,setView]=useState('membrane');
    const [advanced,setAdvanced]=useState(false);
    const [historyKey,setHistoryKey]=useState(0);
    const result=calculateMembrane(s),normal=calculateMembrane(DEFAULTS).vm,active=matchingPreset(s);
    const delta=result.vm===null?null:result.vm-normal;
    const i=IONS.find(item=>item.id===selectedIon),a=s[selectedIon];
    const update=(id,key,value)=>setS(prev=>({...prev,[id]:{...prev[id],[key]:value}}));
    const applyPreset=e=>{
        const id=e.target.value;
        const preset=PRESETS.find(p=>p.id===id);
        if(!preset)return;
        setS(cloneSettings(preset.settings));
        setSelectedIon(PRESET_ION[id]||'potassium');
    };
    const reset=()=>{
        setS(cloneSettings(DEFAULTS));
        setSelectedIon('potassium');
        setAdvanced(false);
        setHistoryKey(k=>k+1);
    };
    return <div>
      <h1 className="mb-3">Resting Membrane Potential</h1>
      <Row>
      <Col xs={12} lg={8} className="order-lg-2 mb-3">
        <Card>
          <Card.Body className="p-2 p-sm-3">
            <Row className="align-items-end mb-2">
              <Col>
                <Form.Group controlId="rmp-preset" className="mb-0">
                  <Form.Label className="small font-weight-bold mb-1">Clinical scenario</Form.Label>
                  <Form.Control as="select" size="sm" value={active?active.id:'custom'} onChange={applyPreset}>
                    <option value="custom" disabled>Custom scenario</option>
                    {PRESETS.map(p=><option key={p.id} value={p.id}>{p.label}</option>)}
                  </Form.Control>
                </Form.Group>
              </Col>
              <Col xs="auto"><Button size="sm" type="button" variant="outline-secondary" onClick={reset}>Reset</Button></Col>
            </Row>
            <div className="border rounded px-2 py-2 mb-3">
              <div className="d-flex flex-wrap justify-content-between align-items-center">
                <div className="mr-2"><small className="text-muted">Membrane potential</small><h2 className="mb-0 text-primary" aria-live="polite">{result.vm===null?'Undefined':fmt(result.vm)+' mV'}</h2></div>
                <div className="text-right"><small className="text-muted">Change vs resting neuron</small><div className="font-weight-bold">{delta===null?'—':(delta>0?'+':'')+fmt(delta)+' mV'}</div><Badge variant={delta===null||Math.abs(delta)<.05?'secondary':delta>0?'warning':'info'}>{delta===null?'No passive voltage':Math.abs(delta)<.05?'Baseline':delta>0?'Depolarized':'Hyperpolarized'}</Badge></div>
              </div>
              <div className="d-flex flex-wrap justify-content-between border-top pt-1 mt-2 small">
                {result.rows.map(r=><span key={r.id} style={{color:r.color}} className="mr-2">E<sub>{r.symbol}</sub> <strong>{fmt(r.e)} mV</strong></span>)}
              </div>
              {result.vm===null&&<p className="small text-danger mb-0 mt-1">All passive pathways closed: the Goldman model cannot determine a unique voltage.</p>}
            </div>
            <Row>
              <Col xs={12} md={6} className="mb-2">
                <h6 className="mb-2">Visualization</h6>
                <div className="d-flex flex-wrap mb-2" role="group" aria-label="Choose visualization">
                  {VIEWS.map(v=><Button key={v.id} type="button" size="sm" variant={view===v.id?'primary':'outline-secondary'} aria-pressed={view===v.id} className="mr-1 mb-1" onClick={()=>setView(v.id)}>{v.label}</Button>)}
                </div>
                <div className="border rounded p-2" style={{minHeight:160}}>
                  {view==='membrane'&&<><div className="mx-auto" style={{maxWidth:390}}><Membrane result={result}/></div><p className="small text-muted mb-0">Arrows indicate net passive ion movement, not magnitude.</p></>}
                  {view==='potentials'&&<><VoltageMap result={result}/><p className="small text-muted mb-0">Compare equilibrium potentials with Vₘ.</p></>}
                  {view==='potassium'&&<><PotassiumGraph settings={s} result={result}/><div className="small"><span style={{color:'#198754'}}>– – Eₖ</span> <span className="ml-2 text-dark">━ Vₘ</span> <span className="ml-2 text-primary">● Current</span></div><p className="small text-muted mb-0">Other settings fixed. Shaded: normal serum K⁺ range.</p></>}
                  {/* Keep recording even when this view is hidden. History cleans up on unmount. */}
                  <div hidden={view!=='history'}><History key={historyKey} vm={result.vm}/></div>
                  {view==='details'&&<><Table size="sm" responsive className="small mb-1"><thead><tr><th>Ion</th><th>Eᵢ</th><th>Vₘ − Eᵢ</th><th>P</th><th>Flux</th></tr></thead><tbody>{result.rows.map(r=><tr key={r.id}><th style={{color:r.color}}>{r.symbol}</th><td>{fmt(r.e)}</td><td>{fmt(r.driving)}</td><td>{Number(r.permeability.toPrecision(3))}</td><td>{r.movement}</td></tr>)}</tbody></Table><p className="small text-muted mb-0">Voltages in mV. P is relative permeability. Chloride particle movement is opposite conventional current.</p></>}
                </div>
              </Col>
              <Col xs={12} md={6}>
                <h6 className="mb-2">Adjust ion settings</h6>
                <div className="d-flex mb-2" role="group" aria-label="Choose ion to edit">
                  {IONS.map(item=><Button key={item.id} type="button" size="sm" variant="outline-secondary" aria-pressed={selectedIon===item.id} className="flex-fill mr-1" style={{color:selectedIon===item.id?'white':item.color,backgroundColor:selectedIon===item.id?item.color:'transparent',borderColor:item.color}} onClick={()=>setSelectedIon(item.id)}>{item.symbol}</Button>)}
                </div>
                <div className="border rounded p-2" key={i.id}>
                  <div className="d-flex flex-wrap justify-content-between align-items-center mb-1"><strong className="small" style={{color:i.color}}>{i.label}</strong><Form.Check type="switch" className="small" id={'rmp-open-'+i.id} label="Permeable" checked={a.permeability>0} onChange={e=>{const checked=e.target.checked;update(i.id,'permeability',checked?DEFAULTS[i.id].permeability:0);}}/></div>
                  <Control id={'rmp-out-'+i.id} label="Outside (mM)" value={a.outside} min={.5} max={i.id==='potassium'?50:600} step={.5} onChange={v=>update(i.id,'outside',v)}/>
                  <Control id={'rmp-in-'+i.id} label="Inside (mM)" value={a.inside} min={.5} max={600} step={.5} onChange={v=>update(i.id,'inside',v)}/>
                  <Control id={'rmp-p-'+i.id} label="Relative P (log)" value={a.permeability} min={.001} max={10} step={.001} log disabled={a.permeability===0} onChange={v=>update(i.id,'permeability',v)}/>
                  <div className="small text-muted">{a.permeability===0?'Closed pathway · P = 0':'P is unitless and relative.'}</div>
                </div>
              </Col>
            </Row>
            <div className="border-top pt-2 mt-2">
              <Button size="sm" type="button" variant="link" className="p-0 mr-3" aria-expanded={advanced} onClick={()=>setAdvanced(v=>!v)}>{advanced?'Hide advanced settings':'Advanced settings'}</Button>
              <small className="text-muted">Temperature: {s.temperature} °C</small>
              {advanced&&<div className="mt-2" style={{maxWidth:330}}><Control id="rmp-temperature" label="Temperature (°C)" value={s.temperature} min={0} max={45} step={.5} onChange={v=>setS(prev=>({...prev,temperature:v}))}/></div>}
              <details className="small mt-2"><summary>About this scenario</summary><p className="mb-0 mt-1">{active?active.description:'Explore how the selected gradients and permeability ratios affect the steady-state potential.'}</p></details>
            </div>
          </Card.Body>
        </Card>
        <p className="small text-muted mt-2 mb-0">Passive steady-state teaching model; not a dynamic action potential, ion-transport or clinical risk prediction.</p>
      </Col>
      <Col xs={12} lg={4} className="order-lg-1">
        <p>The resting membrane potential is the voltage inside a cell relative to the extracellular fluid when there is no applied stimulus. A typical neuron maintains a negative voltage because its membrane is much more permeable to potassium than sodium at rest.</p>
        <h3>The electrochemical gradient</h3><p>Concentration gradients favor diffusion, while the electrical gradient attracts or repels charged ions. The Nernst potential is the voltage at which these two forces balance for a particular ion. At that voltage, its net passive movement is zero.</p>
        <MathJax.Provider><div className="text-center my-3"><MathJax.Node formula={'E_i=\\frac{RT}{z_i F}\\ln\\frac{[i]_o}{[i]_i}'}/></div><h3>Goldman-Hodgkin-Katz equation</h3><p>When several ions are permeable, the Goldman equation estimates the steady-state potential at which their summed passive electrical current is zero. Individual ions can still move across the membrane.</p><div className="text-center my-3" style={{overflowX:'auto'}}><MathJax.Node formula={'V_m=\\frac{RT}{F}\\ln\\frac{P_K[K^+]_o+P_{Na}[Na^+]_o+P_{Cl}[Cl^-]_i}{P_K[K^+]_i+P_{Na}[Na^+]_i+P_{Cl}[Cl^-]_o}'}/></div></MathJax.Provider>
        <p>Chloride concentrations are reversed in the Goldman equation because chloride is negatively charged. Permeabilities are relative coefficients: multiplying all three by the same positive constant leaves the voltage unchanged.</p>
        <h3>Maintaining the gradients</h3><p>The Na⁺/K⁺ ATPase exports three sodium ions and imports two potassium ions per ATP. It maintains their gradients over time and also contributes an electrogenic current. The passive Goldman model here does not explicitly include that current or evolving concentrations.</p>
        <Alert variant="info"><strong>Clinical connection</strong><p className="mb-0">Hyperkalemia generally depolarizes excitable cells. Persistent depolarization can inactivate sodium channels, so a less negative resting potential does not necessarily mean greater excitability. The simulator does not predict action potential threshold or rhythm.</p></Alert>
        <h3>Take it Further</h3>
        {[['Why does increasing extracellular K⁺ depolarize a resting neuron?','It reduces the outward potassium chemical gradient, making Eₖ and typically Vₘ less negative.'],['What happens if only potassium channels are permeable?','The Goldman voltage equals Eₖ. Try the K⁺-selective preset.'],['Can opening chloride channels depolarize a cell?','Yes, when ECl is more positive than Vm. Whether this is excitatory depends on other factors, including shunting and threshold.'],['Why does changing all permeabilities by the same factor leave Vm unchanged?','Only the relative permeabilities matter in the Goldman voltage equation. Absolute current and membrane resistance can still change.'],['Why is gradient failure not instantaneous after pump inhibition?','Stored ion gradients dissipate over time. This is a fixed-gradient model, not a metabolic simulation.']].map(([q,a])=><details key={q} className="mb-3"><summary>{q}</summary><p className="small mt-2">{a}</p></details>)}
        <p>Continue to <Link to="/action-potential">Action Potential</Link> or <Link to="/equilibrium-potential">Equilibrium Potential</Link>.</p>
        <h4>References</h4><ul className="small"><li><a href="https://doi.org/10.1152/advan.00029.2004" target="_blank" rel="noopener noreferrer">Wright SH. Generation of resting membrane potential. Adv Physiol Educ. 2004;28:139–142.</a></li><li><a href="https://www.ncbi.nlm.nih.gov/books/NBK10931/" target="_blank" rel="noopener noreferrer">Purves D, et al. The Ionic Basis of the Resting Membrane Potential. Neuroscience. 2nd ed.</a></li><li><a href="https://www.ncbi.nlm.nih.gov/books/NBK538338/" target="_blank" rel="noopener noreferrer">Physiology, Resting Potential. StatPearls.</a></li></ul>
      </Col>
      </Row>
    </div>;
}
