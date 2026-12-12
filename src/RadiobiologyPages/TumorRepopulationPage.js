import React, { useState } from 'react';
import { Alert, Button, Col, Form, InputGroup, Row, Table } from 'react-bootstrap';
import RangeSlider from 'react-bootstrap-range-slider';
import 'react-bootstrap-range-slider/dist/react-bootstrap-range-slider.css';
import MathJax from 'react-mathjax';

export const DEFAULTS = { initialLog: 9, alpha: 0.30, beta: 0.03, dose: 2,
  fractions: 35, kickOff: 28, doublingTime: 4, missed: 5, after: 20 };

// Every preset is a complete scenario, not a partial update to the current state.
// Schedules are clinical examples; clonogen counts and biology are illustrative.
export const PRESETS = [
  { id: 'conventional', label: 'Conventional definitive RT',
    description: '70 Gy in 35 fractions without a treatment break. Establish a reference course for head and neck SCC.',
    settings: { ...DEFAULTS, missed: 0 } },
  { id: 'mucositis', label: 'Mucositis-related break',
    description: '70 Gy in 35 fractions with five missed weekdays after fraction 20. Isolate the impact of a toxicity-related interruption.',
    settings: { ...DEFAULTS } },
  { id: 'rapid', label: 'Rapidly repopulating tumor',
    description: 'Same dose and break as the mucositis scenario, but acceleration begins on day 21 and clonogens double every two days. Illustrative aggressive growth.',
    settings: { ...DEFAULTS, kickOff: 21, doublingTime: 2 } },
  { id: 'glottic', label: 'Early glottic SCC',
    description: '63 Gy in 28 fractions of 2.25 Gy with a three-weekday break and a smaller hypothetical starting tumor burden.',
    settings: { ...DEFAULTS, initialLog: 8, dose: 2.25, fractions: 28, missed: 3, after: 20 } },
  { id: 'postoperative', label: 'Postoperative RT',
    description: '60 Gy in 30 fractions with two missed weekdays and an illustrative microscopic residual burden. Day 0 is the first radiation fraction, not surgery.',
    settings: { ...DEFAULTS, initialLog: 6, fractions: 30, missed: 2, after: 15 } },
  { id: 'palliative', label: 'Short-course palliative RT',
    description: '30 Gy in 10 fractions with two missed weekdays. Both courses finish before the assumed onset of accelerated repopulation. This does not imply delays are harmless in real patients.',
    settings: { ...DEFAULTS, initialLog: 10, dose: 3, fractions: 10, missed: 2, after: 5 } }
];

export function matchingPreset(state) {
  return PRESETS.find(preset => Object.keys(DEFAULTS).every(key => preset.settings[key] === state[key]));
}

// Day 0 is Monday, immediately before the first fraction. All fractions occur
// at the same time of day. A gap skips scheduled weekdays, not calendar days.
export function buildSchedule(fractions, missed = 0, after = 0) {
  if (!Number.isInteger(fractions) || fractions < 1 || fractions > 100 ||
      !Number.isInteger(missed) || missed < 0 || missed > 100 ||
      !Number.isInteger(after) || after < 0 || after > fractions ||
      (missed > 0 && (after === 0 || after === fractions))) {
    throw new RangeError('Invalid fraction count or interruption. A break must occur between delivered fractions.');
  }
  const days = [], skipped = [];
  for (let day = 0; days.length < fractions; day++) {
    if (day % 7 >= 5) continue;
    if (days.length === after && skipped.length < missed) skipped.push(day);
    else days.push(day);
  }
  return { days, skipped, endDay: days[days.length - 1] };
}

// Calculate in log space. Fractional expected counts are not literal cells.
export function simulateCourse(options, schedule) {
  const { initialLog, alpha, beta, dose, kickOff, doublingTime } = options;
  if (![initialLog, alpha, beta, dose, kickOff, doublingTime].every(Number.isFinite) ||
      initialLog < 0 || initialLog > 300 || alpha < 0 || beta < 0 || dose < 0 ||
      kickOff < 0 || doublingTime <= 0 || !schedule || !Array.isArray(schedule.days) ||
      !schedule.days.length || schedule.days[0] !== 0 ||
      schedule.days.some((day, i) => !Number.isInteger(day) || day < 0 || (i > 0 && day <= schedule.days[i - 1]))) {
    throw new RangeError('Invalid radiobiology parameters or schedule.');
  }
  const kill = alpha * dose + beta * dose * dose;
  const killLog = kill / Math.LN10;
  const growth = day => Math.max(0, day - kickOff) / doublingTime * Math.LOG10E * Math.LN2;
  const points = [];
  let delivered = 0;
  const endDay = schedule.days[schedule.days.length - 1];
  const treatmentDays = new Set(schedule.days);
  // Include a pre-fraction point every day and a post-fraction point on treatment days.
  // This preserves the vertical radiation kill and growth between treatments.
  for (let day = 0; day <= endDay; day++) {
    const before = initialLog - delivered * killLog + growth(day);
    points.push({ day, log: before, delivered, phase: 'before' });
    if (treatmentDays.has(day)) {
      delivered++;
      points.push({ day, log: initialLog - delivered * killLog + growth(day), delivered, phase: 'after' });
    }
  }
  const finalLog = initialLog - delivered * killLog + growth(endDay);
  const growthDays = Math.max(0, endDay - kickOff);
  const bed = alpha > 0 ? (delivered * kill - Math.LN2 * growthDays / doublingTime) / alpha : null;
  return { points, endDay, finalLog, expectedClonogens: Math.pow(10, finalLog),
    growthDays, delivered, totalDose: delivered * dose, fractionSurvival: Math.exp(-kill), bed };
}

export function compareCourses(options) {
  const planned = buildSchedule(options.fractions);
  const interrupted = buildSchedule(options.fractions, options.missed, options.after);
  const standard = simulateCourse(options, planned);
  const delayed = simulateCourse(options, interrupted);
  return { planned, interrupted, standard, delayed,
    extraDays: delayed.endDay - standard.endDay,
    logRatio: delayed.finalLog - standard.finalLog,
    fold: Math.pow(10, delayed.finalLog - standard.finalLog) };
}

function formatCount(log) {
  if (log >= -2 && log < 4) return Math.pow(10, log).toLocaleString('en-US', { maximumFractionDigits: 3 });
  const exponent = Math.floor(log);
  return `${Math.pow(10, log - exponent).toFixed(2)}e${exponent >= 0 ? '+' : ''}${exponent}`;
}
function formatFold(log) {
  return log < 4 ? Math.pow(10, log).toFixed(2) : formatCount(log);
}

function RepopulationRange({ id, label, value, onChange, min, max, step, variant = 'dark' }) {
  const [draft, setDraft] = useState(null);
  const commit = raw => {
    if (String(raw).trim() === '' || !Number.isFinite(Number(raw))) return;
    const rounded = min + Math.round((Number(raw) - min) / step) * step;
    onChange(Number(Math.max(min, Math.min(max, rounded)).toFixed(4)));
  };
  return (
    <Form.Group controlId={id}>
      <Form.Label><strong>{label}</strong></Form.Label>
      <Row className="align-items-center">
        <Col xs={12} sm={5}>
          <InputGroup size="sm">
            <InputGroup.Prepend>
              <Button type="button" variant={variant} aria-label={`Decrease ${label}`} disabled={value <= min}
                onClick={() => { setDraft(null); commit(value - step); }}>−</Button>
            </InputGroup.Prepend>
            <Form.Control type="number" min={min} max={max} step={step}
              value={draft === null ? value : draft}
              onChange={e => setDraft(e.target.value)}
              onBlur={() => { if (draft !== null) commit(draft); setDraft(null); }}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }} />
            <InputGroup.Append>
              <Button type="button" variant={variant} aria-label={`Increase ${label}`} disabled={value >= max}
                onClick={() => { setDraft(null); commit(value + step); }}>+</Button>
            </InputGroup.Append>
          </InputGroup>
        </Col>
        <Col xs={12} sm={7} className="mt-2 mt-sm-0">
          <RangeSlider id={`${id}-slider`} aria-label={label} variant={variant} value={value}
            min={min} max={max} step={step} tooltip="off"
            onChange={e => { setDraft(null); commit(e.target.value); }} />
        </Col>
      </Row>
    </Form.Group>
  );
}

function CourseGraph({ result, kickOff }) {
  const { standard, delayed, interrupted } = result;
  const left = 63, right = 538, top = 28, bottom = 286;
  const maxDay = Math.max(7, Math.ceil(delayed.endDay / 7) * 7);
  const logs = standard.points.concat(delayed.points).map(p => p.log);
  const minLog = Math.min(0, Math.floor(Math.min(...logs)));
  const maxLog = Math.max(1, Math.ceil(Math.max(...logs)));
  const tickStep = Math.max(1, Math.ceil((maxLog - minLog) / 8));
  const lo = Math.floor(minLog / tickStep) * tickStep;
  const hi = Math.ceil(maxLog / tickStep) * tickStep;
  const x = day => left + day / maxDay * (right - left);
  const y = log => top + (hi - log) / (hi - lo) * (bottom - top);
  const path = points => points.map((p, i) => `${i ? 'L' : 'M'}${x(p.day).toFixed(2)} ${y(p.log).toFixed(2)}`).join(' ');
  const yTicks = Array.from({ length: Math.round((hi-lo)/tickStep)+1 }, (_, i) => lo+i*tickStep);
  const xStep = maxDay > 70 ? 14 : 7;
  const xTicks = Array.from({ length: Math.floor(maxDay/xStep)+1 }, (_, i) => i*xStep);
  const firstMiss = interrupted.skipped[0];
  const lastMiss = interrupted.skipped[interrupted.skipped.length - 1];
  const resume = interrupted.days.find(day => day > lastMiss);
  return (
    <div className="border rounded p-2 mb-3">
      <h5 className="text-center mb-0">Expected Surviving Tumor Clonogens</h5>
      <svg viewBox="0 0 560 337" width="100%" role="img" aria-label={`Expected clonogens on a logarithmic scale. Standard treatment ends on day ${standard.endDay} with ${formatCount(standard.finalLog)} expected clonogens; interrupted treatment ends on day ${delayed.endDay} with ${formatCount(delayed.finalLog)}.`}>
        {kickOff < delayed.endDay && <rect x={x(kickOff)} y={top} width={x(delayed.endDay)-x(kickOff)} height={bottom-top} fill="#28a745" opacity="0.08" />}
        {interrupted.skipped.length > 0 && <rect x={x(firstMiss)} y={top} width={x(resume)-x(firstMiss)} height={bottom-top} fill="#ffc107" opacity="0.24" />}
        {yTicks.map(v => <g key={v}><line x1={left} x2={right} y1={y(v)} y2={y(v)} stroke="#ced4da" strokeDasharray="3 4"/><text x={left-8} y={y(v)+4} textAnchor="end" fontSize="12" fill="#495057">10<tspan baselineShift="super" fontSize="9">{v}</tspan></text></g>)}
        {xTicks.map(day => <g key={day}><line x1={x(day)} x2={x(day)} y1={top} y2={bottom} stroke="#e9ecef"/><text x={x(day)} y={bottom+19} textAnchor="middle" fontSize="11" fill="#495057">{day}</text></g>)}
        <path d={`M${left} ${top} V${bottom} H${right}`} fill="none" stroke="#495057" strokeWidth="1.3"/>
        {kickOff <= delayed.endDay && <g><line x1={x(kickOff)} x2={x(kickOff)} y1={top} y2={bottom} stroke="#218838" strokeDasharray="5 4"/><text x={x(kickOff)} y={top-8} textAnchor={kickOff > maxDay*0.8 ? 'end' : 'start'} fontSize="11" fill="#218838"> Day {kickOff}: acceleration</text></g>}
        <path d={path(standard.points)} stroke="#007bff" strokeWidth="3" fill="none" strokeLinejoin="round"/>
        <path d={path(delayed.points)} stroke="#dc3545" strokeWidth="2.6" strokeDasharray="6 3" fill="none" strokeLinejoin="round"/>
        <circle cx={x(standard.endDay)} cy={y(standard.finalLog)} r="5" fill="#007bff" stroke="white"/>
        <circle cx={x(delayed.endDay)} cy={y(delayed.finalLog)} r="4" fill="#dc3545" stroke="white"/>
        <text x={(left+right)/2} y="328" textAnchor="middle" fill="#343a40" fontSize="13">Elapsed days since first fraction (day 0)</text>
        <text transform={`translate(15 ${(top+bottom)/2}) rotate(-90)`} textAnchor="middle" fill="#343a40" fontSize="12">Expected clonogens (log scale)</text>
      </svg>
      <div className="small d-flex justify-content-center flex-wrap">
        <span className="text-primary mr-3">━ Uninterrupted</span><span className="text-danger mr-3">┄ Interrupted</span>
        <span className="mr-3" style={{color:'#856404'}}>■ Gap (includes weekends)</span><span className="text-success">┄ Repopulation onset</span>
      </div>
      <p className="small text-muted mt-2 mb-0">Each vertical drop is one fraction; growth occurs between exposures after the selected onset. Each curve stops immediately after its own final fraction. The axis includes values below one because these are expected counts, not literal fractional cells.</p>
    </div>
  );
}

function CourseResults({ result, state }) {
  const { standard, delayed, extraDays, logRatio, interrupted } = result;
  return (
    <div className="border rounded p-3 mb-3">
      <Row className="mb-3">
        <Col xs={6}><small>Extra calendar days</small><h3 className="mb-0">+{extraDays}</h3></Col>
        <Col xs={6}><small>Expected clonogens: interrupted / planned</small><h3 className="text-danger mb-0">{formatFold(logRatio)}×</h3></Col>
      </Row>
      <Table size="sm" responsive className="small mb-3">
        <thead><tr><th scope="col">Endpoint</th><th scope="col" className="text-primary">Planned</th><th scope="col" className="text-danger">Interrupted</th></tr></thead>
        <tbody>
          <tr><th scope="row">Delivered fractions</th><td>{standard.delivered}</td><td>{delayed.delivered}</td></tr>
          <tr><th scope="row">Total physical dose</th><td>{standard.totalDose.toFixed(1)} Gy</td><td>{delayed.totalDose.toFixed(1)} Gy</td></tr>
          <tr><th scope="row">Last fraction (elapsed day)</th><td>{standard.endDay}</td><td>{delayed.endDay}</td></tr>
          <tr><th scope="row">Days after acceleration onset</th><td>{standard.growthDays}</td><td>{delayed.growthDays}</td></tr>
          <tr><th scope="row">Expected clonogens at completion</th><td>{formatCount(standard.finalLog)}</td><td>{formatCount(delayed.finalLog)}</td></tr>
          <tr><th scope="row">Time-corrected tumor BED (Gy)</th><td>{standard.bed.toFixed(1)}</td><td>{delayed.bed.toFixed(1)}</td></tr>
        </tbody>
      </Table>
      <p className="small mb-1">Per-fraction surviving fraction: {(100*standard.fractionSurvival).toFixed(2)}%.</p>
      <p className="small mb-1">Missed scheduled weekdays: {interrupted.skipped.length ? interrupted.skipped.join(', ') : 'None'}.</p>
      <p className="small mb-1">Modeled time-related BED loss from interruption: <strong>{(standard.bed-delayed.bed).toFixed(2)} Gy</strong> (same α/β = {(state.alpha/state.beta).toFixed(1).replace('Infinity','∞')} Gy).</p>
      <p className="small text-muted mb-0">BED values compare the two modeled tumor endpoints; they are not a prescription for compensating missed treatments. Counts and fold changes are not recurrence probabilities.</p>
    </div>
  );
}

export default function TumorRepopulationPage() {
  const [state, setState] = useState(DEFAULTS);
  const [resetKey, setResetKey] = useState(0);
  const update = (key, value) => setState(previous => {
    const next = { ...previous, [key]: value };
    next.after = Math.max(1, Math.min(next.after, next.fractions-1));
    return next;
  });
  const result = compareCourses(state);
  const selectedPreset = matchingPreset(state);
  const applyPreset = preset => {
    setState({ ...preset.settings });
    setResetKey(k => k+1); // Clear uncommitted numeric input drafts.
  };
  const control = (key, label, min, max, step, variant = 'dark') => (
    <RepopulationRange key={key} id={`repopulation-${key}`} label={label} min={min} max={max} step={step} value={state[key]} variant={variant} onChange={v => update(key, v)}/>
  );
  return (
    <div>
      <Row>
        <Col xs={12} md={6}>
          <h1>Tumor Repopulation</h1>
          <p>Radiation kills clonogenic tumor cells, but surviving clonogens can proliferate during treatment. Repopulation is one of the five Rs of radiobiology and helps explain why overall treatment time matters even when the prescribed total dose is delivered.</p>
          <h2>Accelerated Repopulation</h2>
          <p>Head and neck squamous cell carcinomas may accelerate repopulation during fractionated radiation, classically after about three to four weeks. The onset and rate vary between tumors. This simulation models a simplified step change in growth at a selected kick-off time, with no net growth before that point.</p>
          <h2>Radiation Cell Kill</h2>
          <p>Each equal fraction of size d reduces the expected clonogenic population according to the linear-quadratic model:</p>
          <MathJax.Provider>
            <div className="text-center mb-3"><MathJax.Node formula={'S_f=e^{-(\\alpha d+\\beta d^2)}'}/></div>
          </MathJax.Provider>
          <h2>Growth Between Fractions</h2>
          <p>After the kick-off time, the expected number of clonogens grows exponentially with an effective doubling time. Combining this growth with radiation cell kill gives:</p>
          <MathJax.Provider>
            <div className="text-center mb-3"><MathJax.Node formula={'N(t)=N_0\\,e^{-m(t)(\\alpha d+\\beta d^2)}\\,2^{\\max(0,t-T_k)/T_d}'}/></div>
            <div className="text-center mb-3"><MathJax.Node formula={'\\log_{10}N(t)=\\log_{10}N_0-\\frac{m(t)(\\alpha d+\\beta d^2)}{\\ln 10}+\\frac{\\max(0,t-T_k)}{T_d}\\log_{10}2'}/></div>
          </MathJax.Provider>
          <dl>
            <dt>N₀</dt><dd>Initial expected clonogenic population, not total tumor cell count.</dd>
            <dt>m(t)</dt><dd>Number of fractions delivered by elapsed time t.</dd>
            <dt>Tₖ (days)</dt><dd>Onset of accelerated repopulation.</dd>
            <dt>Tᵈ (days)</dt><dd>Effective doubling time during accelerated repopulation; smaller values mean faster growth.</dd>
          </dl>
          <h2>Time-Corrected BED</h2>
          <p>Repopulation reduces the modeled biological effect of radiation. For n equal fractions ending at elapsed time T:</p>
          <MathJax.Provider>
            <div className="text-center mb-3"><MathJax.Node formula={'BED=nd\\left(1+\\frac{\\beta d}{\\alpha}\\right)-\\frac{\\ln 2}{\\alpha T_d}\\max(0,T-T_k)'}/></div>
          </MathJax.Provider>
          <p>At fixed radiation dose and fraction count, if both courses finish after acceleration begins, an additional ΔT days increases the expected remaining clonogens by a factor of 2 raised to ΔT/Tᵈ. This is not a patient-specific prediction or a dose compensation recommendation.</p>
          <h2>Clinical Relevance</h2>
          <p>Unplanned interruptions can prolong radiation and compromise tumor control. Accelerated fractionation attempts to limit repopulation by shortening overall treatment time. In contrast, hyperfractionation principally reduces fraction size to spare late-reacting normal tissue. Normal tissue toxicity and safe recovery also matter; schedule changes must be evaluated by the treating radiation oncology team.</p>
          <h3>Take it Further</h3>
          <ul>
            <li>Compare the conventional definitive RT and mucositis presets. Why do the curves overlap in the first scenario but diverge in the second?</li>
            <li>Compare the mucositis and rapid repopulation presets. They have the same dose and gap; what explains their different outcomes?</li>
            <li>Compare the early glottic and postoperative presets. Which inputs differ, and why can their final expected counts not be used to rank clinical efficacy?</li>
            <li>With the default seven-week course, skip five weekdays. How many additional calendar days are required, and why?</li>
            <li>Compare doubling times of 2 and 4 days. How does this change the effect of the same delay?</li>
            <li>Shorten the course to 10 fractions and set kick-off to day 28. What happens if both courses finish before the kick-off time?</li>
            <li>Move the interruption earlier or later while keeping both finish dates unchanged. Why does this simple model give the same final result?</li>
          </ul>
        </Col>
        <Col xs={12} md={6}>
          <p>Compare a Monday–Friday radiation course with the same course interrupted by missed weekday treatments. All missed fractions are delivered later; weekends remain treatment-free. Day 0 is the first treatment day.</p>
          <h5>Clinical scenario presets</h5>
          <p className="small text-muted mb-2">Choose a scenario to replace all settings. Radiation schedules are examples; biological inputs are illustrative, not patient-specific estimates.</p>
          <div className="d-flex flex-wrap mb-2" role="group" aria-label="Clinical scenario presets">
            {PRESETS.map(preset => (
              <Button key={preset.id} type="button" size="sm" className="mr-2 mb-2"
                variant={selectedPreset === preset ? 'primary' : 'outline-primary'}
                aria-pressed={selectedPreset === preset}
                onClick={() => applyPreset(preset)}>{preset.label}</Button>
            ))}
          </div>
          <Alert variant="light" className="border small mb-3" aria-live="polite">
            <strong>{selectedPreset ? selectedPreset.label : 'Custom scenario'}</strong>
            <div>{selectedPreset ? selectedPreset.description : 'One or more parameters have been changed. Select a preset to load its complete settings again.'}</div>
          </Alert>
          <CourseGraph result={result} kickOff={state.kickOff}/>
          <Form onSubmit={e => e.preventDefault()}>
            <div key={resetKey}>
              <h5>Treatment schedule</h5>
              {control('dose','Dose per fraction (Gy)',1,3,0.05,'primary')}
              {control('fractions','Number of fractions',10,40,1,'primary')}
              {control('missed','Missed weekday fractions',0,10,1,'danger')}
              {control('after','Interrupt after delivered fraction',1,state.fractions-1,1,'danger')}
              <h5>Tumor radiobiology</h5>
              {control('kickOff','Acceleration onset (elapsed days)',0,42,1,'success')}
              {control('doublingTime','Effective doubling time (days)',1,14,0.5,'success')}
              {control('initialLog','Initial clonogens (log₁₀ N₀)',6,11,0.5)}
              <p className="small text-muted">Initial expected clonogens: {formatCount(state.initialLog)}</p>
              {control('alpha','Alpha (α), Gy⁻¹',0.1,0.5,0.01)}
              {control('beta','Beta (β), Gy⁻²',0,0.08,0.005)}
            </div>
          </Form>
          <CourseResults result={result} state={state}/>
          {result.delayed.endDay < state.kickOff && <Alert variant="info" className="small">Both courses finish before the selected repopulation onset. The model predicts no time penalty because early net growth is assumed to be zero.</Alert>}
          <Button type="button" variant="dark" onClick={() => applyPreset(PRESETS.find(preset => preset.id === 'mucositis'))}>Reset to default scenario</Button>
          <p className="text-muted mt-3 small">Educational model only. Assumes constant α and β, complete interfraction repair, exponential growth after an abrupt onset, no pre-onset net growth, no oxygenation changes, and no additional compensatory fractions or weekend treatments. It omits normal tissue constraints, heterogeneous sensitivity, immune effects and growth saturation. Expected counts below one are not proof of eradication. Not for clinical planning.</p>
        </Col>
      </Row>
      <hr/>
      <h5>References</h5>
      <ol className="small pl-4">
        <li>Husain ZA, St John M. Radiotherapy principles in head and neck cancer: radiation physics, radiobiology, and clinical principles. In: <em>Cummings Otolaryngology: Head and Neck Surgery</em>. 8th ed. Elsevier; 2026:1112–1132.e4.</li>
        <li><a href="https://www.eviq.org.au/radiation-oncology/head-and-neck/584-head-and-neck-glottic-larynx-squamous-cell-car" target="_blank" rel="noopener noreferrer">eviQ: Glottic larynx squamous cell carcinoma, definitive external beam radiotherapy.</a></li>
        <li><a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC7384409/" target="_blank" rel="noopener noreferrer">ASTRO–ESTRO consensus: examples of head and neck radiotherapy fractionation schedules.</a></li>
        <li><a href="https://pubmed.ncbi.nlm.nih.gov/3390344/" target="_blank" rel="noopener noreferrer">Withers et al. The hazard of accelerated tumor clonogen repopulation during radiotherapy.</a></li>
        <li><a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC4597087/" target="_blank" rel="noopener noreferrer">González Ferreira et al. Effect of radiotherapy delay in overall treatment time on local control and survival in head and neck cancer: Review of the literature.</a></li>
        <li><a href="https://www.wjgnet.com/2218-4333/full/v16/i10/109247.htm" target="_blank" rel="noopener noreferrer">González Ferreira et al. Radiotherapy treatment time delay evidence, part I: Update on cervical, anal, prostate, and head and neck cancers.</a></li>
      </ol>
    </div>
  );
}
