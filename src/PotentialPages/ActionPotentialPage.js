import React, { useEffect, useRef, useState } from 'react';
import { Row, Col, Button, Form, Alert, Badge } from 'react-bootstrap';
import { Link } from 'react-router-dom';
import RangeSlider from 'react-bootstrap-range-slider';
import 'react-bootstrap-range-slider/dist/react-bootstrap-range-slider.css';

// Classical Hodgkin-Huxley parameters (squid axon, 6.3 C; shifted voltage convention).
// Time in ms, voltage in mV, conductance in mS/cm², current in µA/cm².
export const DT = 0.025;
const SAMPLE_STEPS = 8; // 0.2 ms; independent of the display frame rate.
const MAX_SAMPLES = 7501; // 1.5 s of simulated history.
const C = 1;
const ENA = 50, EK = -77, EL = -54.387;
export const DEFAULTS = { amplitude: 25, width: 1, frequency: 50, duration: 400,
    sodium: 100, potassium: 100, speed: 100, window: 500 };
export const PRESETS = [
    { label: 'Single twitch', settings: { ...DEFAULTS, frequency: 5, duration: 1, window: 300 }, mode: 'single', description: 'One successful spike followed by a slower muscle twitch.' },
    { label: 'Absolute refractory pair', settings: { ...DEFAULTS, window: 80, speed: 40 }, mode: 'pair', interval: 2, description: 'Two pulses just 2 ms apart; the second normally fails to generate a separate spike.' },
    { label: 'Recovered pair', settings: { ...DEFAULTS, window: 80, speed: 40 }, mode: 'pair', interval: 25, description: 'Two pulses 25 ms apart allow recovery of excitability.' },
    { label: 'Separate twitches', settings: { ...DEFAULTS, frequency: 3, duration: 1000, window: 1200, speed: 150 }, mode: 'train', description: 'Low-frequency stimulation allows substantial relaxation.' },
    { label: 'Unfused tetanus', settings: { ...DEFAULTS, frequency: 15, duration: 600, window: 800 }, mode: 'train', description: 'Repeated spikes produce overlapping twitches with partial relaxation.' },
    { label: 'Fused tetanus', settings: { ...DEFAULTS, frequency: 50, duration: 600, window: 800 }, mode: 'train', description: 'Rapidly repeated spikes produce sustained tension with little relaxation.' },
    { label: 'Sodium-channel block', settings: { ...DEFAULTS, sodium: 0, window: 150, speed: 40 }, mode: 'single', description: 'With maximal sodium conductance removed, the same stimulus cannot evoke a regenerative sodium spike.' },
];

// Stable evaluation of x / (1 - exp(-x/k)) at x = 0.
function vtrap(x, k) { return Math.abs(x / k) < 1e-7 ? k * (1 + x / (2 * k)) : -x / Math.expm1(-x / k); }
export function rates(v) {
    return { am: .1 * vtrap(v + 40, 10), bm: 4 * Math.exp(-(v + 65) / 18),
        ah: .07 * Math.exp(-(v + 65) / 20), bh: 1 / (1 + Math.exp(-(v + 35) / 10)),
        an: .01 * vtrap(v + 55, 10), bn: .125 * Math.exp(-(v + 65) / 80) };
}
function gate(x, a, b, dt) { const inf = a / (a + b); return inf + (x - inf) * Math.exp(-(a + b) * dt); }
function currents(v, m, h, n, s) {
    return { na: 120 * s.sodium / 100 * m ** 3 * h * (v - ENA),
        k: 36 * s.potassium / 100 * n ** 4 * (v - EK), leak: .3 * (v - EL) };
}
export function createModel() {
    const v = -65, r = rates(v);
    return { t: 0, steps: 0, v, m: r.am / (r.am + r.bm), h: r.ah / (r.ah + r.bh),
        n: r.an / (r.an + r.bn), calcium: 0, force: 0, pulses: [], calciumEvents: [],
        spikes: [], stimulusTimes: [], count: 0, delivered: 0, lastSpike: -Infinity, current: 0 };
}
// Pulses are inputs, not forced spikes; overlapping pulses add current up to the cap.
export function queuePulse(model, time, settings) {
    const start = Math.max(model.t, time);
    model.pulses.push({ start, end: start + settings.width, amplitude: settings.amplitude, started: false });
}
export function queueTrain(model, settings) {
    const period = 1000 / settings.frequency;
    for (let offset = 0; offset < settings.duration - 1e-9; offset += period) queuePulse(model, model.t + offset, settings);
}
export function stepModel(model, settings, dt = DT) {
    const time = model.t, oldV = model.v;
    let input = 0;
    model.pulses = model.pulses.filter(p => p.end > time + 1e-9);
    model.pulses.forEach(p => { if (p.start <= time + 1e-9) { input += p.amplitude; if (!p.started) { p.started = true; model.delivered++; model.stimulusTimes.push(time); } } });
    // Bound the combined current when several manual clicks overlap.
    input = Math.min(input, 40);
    const r = rates(oldV);
    // Rush-Larsen updates of channel gates; explicit midpoint for membrane voltage.
    const mh = gate(model.m, r.am, r.bm, dt / 2), hh = gate(model.h, r.ah, r.bh, dt / 2), nh = gate(model.n, r.an, r.bn, dt / 2);
    const i0 = currents(oldV, model.m, model.h, model.n, settings);
    const midV = oldV + dt / 2 * (input - i0.na - i0.k - i0.leak) / C;
    const im = currents(midV, mh, hh, nh, settings), rm = rates(midV);
    model.v = oldV + dt * (input - im.na - im.k - im.leak) / C;
    model.m = gate(model.m, rm.am, rm.bm, dt);
    model.h = gate(model.h, rm.ah, rm.bh, dt);
    model.n = gate(model.n, rm.an, rm.bn, dt);
    model.steps++; model.t += dt; model.current = input;
    // A rising zero-crossing is a spike detector, not the firing threshold.
    // The short pulse limit and 2 ms counting guard avoid counting brief oscillations twice.
    if (oldV < 0 && model.v >= 0 && model.t - model.lastSpike > 2 && settings.sodium > 0) {
        model.lastSpike = model.t; model.count++; model.spikes.push(model.t);
        model.calciumEvents.push(model.t + 3); // Illustrative excitation-contraction latency.
    }
    // Phenomenological motor-unit response, not a detailed skeletal-muscle ion model.
    model.calcium *= Math.exp(-dt / 45);
    while (model.calciumEvents.length && model.calciumEvents[0] <= model.t) {
        model.calcium += .8; model.calciumEvents.shift();
    }
    const activation = model.calcium ** 2 / (.75 ** 2 + model.calcium ** 2);
    const tau = activation > model.force ? 18 : 30;
    model.force = activation + (model.force - activation) * Math.exp(-dt / tau);
    while (model.spikes.length && model.spikes[0] < model.t - 1600) model.spikes.shift();
    while (model.stimulusTimes.length && model.stimulusTimes[0] < model.t - 1600) model.stimulusTimes.shift();
    return model;
}
function sample(m) { return { t: m.t, v: m.v, force: m.force, calcium: m.calcium, current: m.current, na: m.m ** 3 * m.h, k: m.n ** 4 }; }
function snapshot(m) { return { t: m.t, v: m.v, force: m.force, calcium: m.calcium, h: m.h,
    count: m.count, delivered: m.delivered, pending: m.pulses.some(p => !p.started), lastSpike: m.lastSpike }; }

function Control({ id, label, value, min, max, step, onChange, unit = '' }) {
    return <Form.Group controlId={id} className="mb-2">
        <Form.Label className="d-flex justify-content-between mb-0"><span>{label}</span><strong>{value}{unit}</strong></Form.Label>
        <RangeSlider id={id} min={min} max={max} step={step} value={value} tooltip="off" onChange={e => { const next = Number(e.target.value); onChange(next); }} />
        <div className="d-flex justify-content-between small text-muted"><span>{min}{unit}</span><span>{max}{unit}</span></div>
    </Form.Group>;
}
function Trace({ history, now, windowMs, kind, spikes, stimuli = [] }) {
    const W = 520, H = 174, left = 55, right = 510, top = 12, bottom = 137;
    const end = Math.max(windowMs, now), start = end - windowMs;
    const x = t => left + (t - start) / windowMs * (right - left);
    const voltage = kind === 'voltage', force = kind === 'force';
    const min = voltage ? -100 : 0, max = voltage ? 60 : force ? 1 : 1;
    const y = v => bottom - (v - min) / (max - min) * (bottom - top);
    const visible = history.filter(p => p.t >= start - .21 && p.t <= end + .01);
    const path = key => visible.map((p,i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(2)},${y(p[key]).toFixed(2)}`).join(' ');
    const ticks = voltage ? [-100,-65,-40,0,40,60] : [0,.25,.5,.75,1];
    const clip = `ap-clip-${kind}`;
    return <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={voltage ? 'Membrane potential versus simulated time' : force ? 'Relative muscle tension versus simulated time' : 'Sodium and potassium channel gating versus simulated time'}>
        <defs><clipPath id={clip}><rect x={left} y={top} width={right-left} height={bottom-top}/></clipPath></defs>
        {ticks.map(v => <g key={v}><line x1={left} x2={right} y1={y(v)} y2={y(v)} stroke="#dee2e6" strokeDasharray="3 3"/><text x={left-7} y={y(v)+4} textAnchor="end" fontSize="11" fill="#495057">{voltage?v:Math.round(v*100)+'%'}</text></g>)}
        {Array.from({length:6},(_,i)=>start+i*windowMs/5).map((v,i)=><g key={i}><line x1={x(v)} x2={x(v)} y1={top} y2={bottom} stroke="#e9ecef"/><text x={x(v)} y={bottom+15} textAnchor="middle" fontSize="10" fill="#495057">{v.toFixed(0)}</text></g>)}
        <path d={`M${left} ${top} V${bottom} H${right}`} fill="none" stroke="#6c757d"/>
        <g clipPath={`url(#${clip})`}>
            {voltage && <line x1={left} x2={right} y1={y(-65)} y2={y(-65)} stroke="#28a745" strokeDasharray="5 4"/>}
            {voltage && stimuli.filter(t=>t>=start&&t<=end).map((t,i)=><line key={i} x1={x(t)} x2={x(t)} y1={bottom-8} y2={bottom} stroke="#e67e22" strokeWidth="1.5"/>)}
            {force && spikes.filter(t=>t>=start&&t<=end).map(t=><line key={t} x1={x(t)} x2={x(t)} y1={top} y2={top+9} stroke="#6c757d"/>)}
            <path d={path(voltage?'v':force?'force':'na')} stroke={voltage?'#007bff':force?'#dc3545':'#007bff'} strokeWidth="1.9" fill="none"/>
            {kind==='gates'&&<path d={path('k')} stroke="#e67e22" strokeWidth="1.9" fill="none"/>}
        </g>
        <text x={(left+right)/2} y={H-3} textAnchor="middle" fontSize="11" fill="#343a40">Simulated time (ms)</text>
        <text transform={`translate(13 ${(top+bottom)/2}) rotate(-90)`} textAnchor="middle" fontSize="11" fill="#343a40">{voltage?'Voltage (mV)':force?'Relative tension':'Open-gate factor'}</text>
    </svg>;
}

export default function ActionPotentialPage() {
    const model = useRef(null), history = useRef(null), settingsRef = useRef(null), runningRef = useRef(true);
    if (!model.current) { model.current = createModel(); history.current = [sample(model.current)]; settingsRef.current = { ...DEFAULTS }; }
    const [settings, setSettings] = useState({ ...DEFAULTS });
    const [running, setRunning] = useState(true);
    const [view, setView] = useState(() => snapshot(model.current));
    const [scenario, setScenario] = useState(null);
    const [showGates, setShowGates] = useState(false);
    const [pairInterval, setPairInterval] = useState(5);
    function publish() { setView(snapshot(model.current)); }
    function change(key, value) { const next = { ...settingsRef.current, [key]: value }; settingsRef.current = next; setSettings(next); setScenario(null); }
    function play(value) { runningRef.current = value; setRunning(value); }
    function reset(next = settingsRef.current) { settingsRef.current = next; setSettings(next); model.current = createModel(); history.current = [sample(model.current)]; publish(); }
    function applyPreset(p) {
        reset({ ...p.settings }); setScenario(p); setPairInterval(p.interval || 5); play(true);
        if (p.mode === 'train') queueTrain(model.current, p.settings);
        else { queuePulse(model.current, 0, p.settings); if (p.mode === 'pair') { queuePulse(model.current, p.interval, p.settings); } }
    }
    function fire() { queuePulse(model.current, model.current.t, settingsRef.current); }
    function pair() { const m = model.current; queuePulse(m,m.t,settingsRef.current); queuePulse(m,m.t+pairInterval,settingsRef.current); publish(); }
    function train() { queueTrain(model.current, settingsRef.current); publish(); }
    function cancelTrain() { const m=model.current; m.pulses=m.pulses.filter(p=>p.started); publish(); }
    useEffect(() => {
        let last = performance.now(), carry = 0;
        const timer = setInterval(() => {
            const now = performance.now(), elapsed = Math.min(100, Math.max(0, now-last)); last=now;
            if (!runningRef.current) { carry=0; return; }
            carry += elapsed * settingsRef.current.speed / 1000;
            const steps = Math.floor(carry / DT); carry -= steps * DT;
            const m = model.current;
            for (let i=0;i<steps;i++) { stepModel(m,settingsRef.current); if (m.steps % SAMPLE_STEPS === 0) history.current.push(sample(m)); }
            if (history.current.length > MAX_SAMPLES) history.current.splice(0,history.current.length-MAX_SAMPLES);
            setView(snapshot(m));
        }, 25);
        return () => clearInterval(timer);
    }, []);
    const s = settings;
    return <div><Row><Col xs={12} md={6}>
        <h1>Action Potential</h1>
        <p>Action potentials are regenerative changes in membrane voltage that transmit electrical signals in neurons and muscle. This simulation models a single excitable membrane region and the slower tension response of a representative skeletal motor unit.</p>
        <h2>Resting Membrane Potential</h2><p>Ion concentration gradients and resting membrane conductances determine the <Link to="/resting-membrane-potential">resting membrane potential</Link>. The sodium-potassium ATPase maintains these gradients over time; it does not directly repolarize each spike.</p>
        <h2>Depolarization and Repolarization</h2><p>When a stimulus depolarizes the membrane sufficiently, voltage-gated sodium channels activate rapidly. Sodium influx produces the upstroke. Sodium-channel inactivation and delayed potassium-channel activation then repolarize the membrane. Persistent potassium conductance produces an afterhyperpolarization.</p>
        <h2>Refractory Periods</h2><p>During the absolute refractory period, sodium-channel availability is insufficient for another regenerative action potential. During the relative refractory period, recovery is incomplete and a larger stimulus may be necessary. Try a pair of pulses with different intervals rather than imposing a fixed button lockout.</p>
        <h2>Muscle Twitch and Tetanic Contraction</h2><p>A motor-neuron spike normally triggers a muscle action potential and calcium release from the sarcoplasmic reticulum. The resulting contraction outlasts the electrical event. If another spike arrives before relaxation, tension summates. With increasing firing frequency, unfused tetanus may progress to fused tetanus. It is <strong>muscle tension, not the action potentials themselves</strong>, that summates.</p>
        <h2>Pharmacology</h2><p>Reducing sodium conductance illustrates the loss of excitability associated with sodium-channel blockade. Reducing potassium conductance illustrates how repolarization can be prolonged; the exact response depends on the membrane model and stimulus.</p>
        <h3>Take it Further</h3><ul><li>Compare one weak stimulus with a suprathreshold stimulus.</li><li>Use paired pulses 2, 8 and 25 ms apart. How does sodium-channel recovery affect the response?</li><li>Compare 3, 15 and 50 Hz stimulation. Why do individual voltage spikes remain distinct while tension becomes sustained?</li><li>Reduce sodium conductance, then potassium conductance. How do firing and repolarization change?</li></ul>
        <h3>References</h3><small><ol><li><a href="https://doi.org/10.1113/jphysiol.1952.sp004764" target="_blank" rel="noreferrer">Hodgkin AL, Huxley AF. A quantitative description of membrane current and its application to conduction and excitation in nerve. J Physiol. 1952;117:500-544.</a></li><li><a href="https://openstax.org/books/anatomy-and-physiology-2e/pages/10-4-nervous-system-control-of-muscle-tension" target="_blank" rel="noreferrer">OpenStax. Nervous System Control of Muscle Tension.</a></li></ol></small>
    </Col><Col xs={12} md={6}>
        <h4>Action Potential Simulator</h4><p className="small">Select a scenario to reset all settings and automatically deliver its stimulus. Or stimulate repeatedly with the manual controls. The simulation runs in slow motion so clicks can occur within physiological intervals. The graphs scroll; pause to inspect a trace or increase the visible time window. Overlapping inputs add up to a maximum of 40 µA/cm².</p>
        <div className="d-flex flex-wrap mb-2">{PRESETS.map(p=><Button key={p.label} type="button" size="sm" variant={scenario===p?'dark':'outline-secondary'} className="mr-1 mb-1" onClick={()=>applyPreset(p)}>{p.label}</Button>)}</div>
        <Alert variant="secondary" className="py-2 small"><strong>{scenario?scenario.label:'Custom scenario'}</strong><div>{scenario?scenario.description:'Apply individual pulses or a stimulus train. Pulses do not guarantee spikes.'}</div></Alert>
        <Row className="text-center mb-2"><Col><small>Membrane voltage</small><h5 className="text-primary">{view.v.toFixed(1)} mV</h5></Col><Col><small>Relative tension</small><h5 className="text-danger">{(view.force*100).toFixed(1)}%</h5></Col></Row>
        <div className="border rounded p-2 mb-2"><h6>Membrane potential</h6><Trace history={history.current} now={view.t} windowMs={s.window} kind="voltage" spikes={model.current.spikes} stimuli={model.current.stimulusTimes}/><small className="text-muted">Green dashed line: model resting voltage (−65 mV). Orange ticks: delivered stimulus pulses.</small><hr className="my-2"/><h6>Muscle tension</h6><Trace history={history.current} now={view.t} windowMs={s.window} kind="force" spikes={model.current.spikes}/><small className="text-muted">Short gray marks: detected action potentials. Tension is a normalized teaching estimate.</small>{showGates&&<><hr className="my-2"/><h6>Voltage-gated channel factors</h6><Trace history={history.current} now={view.t} windowMs={s.window} kind="gates" spikes={model.current.spikes}/><small className="text-muted">Blue: m³h (sodium); orange: n⁴ (potassium). Conductance also depends on the selected maximum channel conductance.</small></>}</div>
        <div className="d-flex flex-wrap align-items-center mb-2"><Badge variant="secondary" className="mr-2">Pulses: {view.delivered}</Badge><Badge variant="primary" className="mr-2">Spikes: {view.count}</Badge><small>Na availability: {(view.h*100).toFixed(0)}%</small></div>
        <div className="d-flex flex-wrap mb-2"><Button type="button" variant="danger" className="mr-1 mb-1" disabled={!running} onClick={fire}>Fire stimulus</Button><Button type="button" variant="primary" className="mr-1 mb-1" disabled={!running} onClick={pair}>Paired pulses</Button><Button type="button" variant="success" className="mr-1 mb-1" disabled={!running||view.pending} onClick={train}>Start train</Button><Button type="button" variant="outline-secondary" className="mr-1 mb-1" disabled={!view.pending} onClick={cancelTrain}>Cancel pending pulses</Button></div>
        <div className="d-flex flex-wrap mb-3"><Button type="button" variant="outline-primary" size="sm" className="mr-1" onClick={()=>play(!running)}>{running?'Pause':'Play'}</Button><Button type="button" size="sm" variant="outline-dark" className="mr-1" onClick={()=>{reset();setScenario(null);}}>Clear traces</Button><Button type="button" size="sm" variant="outline-dark" onClick={()=>{reset({...DEFAULTS});setScenario(null);setPairInterval(5);play(true);}}>Reset defaults</Button></div>
        <Control id="ap-amplitude" label="Stimulus current" value={s.amplitude} min={0} max={40} step={1} onChange={v=>change('amplitude',v)} unit=" µA/cm²"/>
        <Control id="ap-width" label="Pulse width" value={s.width} min={.2} max={1} step={.1} onChange={v=>change('width',v)} unit=" ms"/>
        <Control id="ap-pair" label="Paired-pulse interval" value={pairInterval} min={1} max={40} step={1} onChange={v=>{setPairInterval(v);setScenario(null);}} unit=" ms"/>
        <Control id="ap-frequency" label="Train frequency" value={s.frequency} min={1} max={100} step={1} onChange={v=>change('frequency',v)} unit=" Hz"/>
        <Control id="ap-duration" label="Train duration" value={s.duration} min={1} max={1200} step={1} onChange={v=>change('duration',v)} unit=" ms"/>
        <Control id="ap-speed" label="Playback speed" value={s.speed} min={20} max={500} step={10} onChange={v=>change('speed',v)} unit=" sim ms/s"/>
        <Control id="ap-window" label="Visible time window" value={s.window} min={80} max={1500} step={10} onChange={v=>change('window',v)} unit=" ms"/>
        <details className="mb-3"><summary>Advanced channel settings</summary><Control id="ap-na" label="Maximal sodium conductance" value={s.sodium} min={0} max={100} step={5} onChange={v=>change('sodium',v)} unit="%"/><Control id="ap-k" label="Maximal potassium conductance" value={s.potassium} min={0} max={100} step={5} onChange={v=>change('potassium',v)} unit="%"/><Form.Check id="ap-gates" label="Show channel gating graph" checked={showGates} onChange={e=>{const checked=e.target.checked;setShowGates(checked);}}/></details>
        <Alert variant="info" className="small">The electrical model uses classic Hodgkin–Huxley squid-axon parameters, not a calibrated human motor neuron or skeletal-muscle membrane. The muscle response assumes reliable neuromuscular transmission and uses illustrative calcium and tension kinetics without fatigue. Frequency thresholds and refractory timings vary in real tissues. This models physiological tetanic contraction, not clinical hypocalcemic tetany or cardiac muscle.</Alert>
    </Col></Row></div>;
}
