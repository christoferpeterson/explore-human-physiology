import React, { useState } from 'react';
import { Alert, Button, Col, Form, InputGroup, ProgressBar, Row, Table } from 'react-bootstrap';
import RangeSlider from 'react-bootstrap-range-slider';
import 'react-bootstrap-range-slider/dist/react-bootstrap-range-slider.css';
import MathJax from 'react-mathjax';

const DEFAULTS = { alpha: 0.30, beta: 0.03, dose: 6, fractions: 3 };
const MAX_DOSE = 12;
const PRESETS = [
  { label: 'High α/β (10 Gy)', alpha: 0.30, beta: 0.03 },
  { label: 'Low α/β (3 Gy)', alpha: 0.15, beta: 0.05 },
];

// Complete repair between equal fractions; no repopulation or changes in sensitivity.
export function calculateSurvival(alpha, beta, totalDose, fractions = 1) {
  if (![alpha, beta, totalDose, fractions].every(Number.isFinite) ||
      alpha < 0 || beta < 0 || totalDose < 0 ||
      !Number.isInteger(fractions) || fractions < 1) {
    throw new RangeError('Alpha, beta and dose must be nonnegative; fractions must be a positive integer.');
  }
  const dosePerFraction = totalDose / fractions;
  const linear = alpha * totalDose;
  const quadratic = beta * totalDose * dosePerFraction;
  const logKill = linear + quadratic; // natural logarithm of inverse surviving fraction
  return {
    dosePerFraction, linear, quadratic, logKill,
    log10Survival: -logKill / Math.LN10,
    survival: Math.exp(-logKill),
    alphaBeta: beta > 0 ? alpha / beta : alpha > 0 ? Infinity : null,
  };
}

export function compareSurvival(alpha, beta, totalDose, fractions) {
  const single = calculateSurvival(alpha, beta, totalDose, 1);
  const fractionated = calculateSurvival(alpha, beta, totalDose, fractions);
  return { single, fractionated,
    survivalRatio: Math.exp(single.logKill - fractionated.logKill) };
}

function formatSurvival(value) {
  const percentage = value * 100;
  return `${percentage >= 0.01 ? percentage.toFixed(2) : percentage.toExponential(2)}%`;
}

function formatRatio(value) {
  return value === null ? 'Undefined' : value === Infinity ? '∞' : `${value.toFixed(2)} Gy`;
}

function formatFold(value) {
  return value >= 10000 ? value.toExponential(2) : value.toLocaleString('en-US', { maximumFractionDigits: 2, minimumFractionDigits: 2 });
}

function SurvivalRange({ id, label, value, onChange, min, max, step, variant = 'dark' }) {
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

function SurvivalCurve({ alpha, beta, dose, fractions }) {
  const left = 65, right = 478, top = 22, bottom = 260;
  const decades = Math.max(4, Math.ceil(-calculateSurvival(alpha, beta, MAX_DOSE).log10Survival));
  const x = d => left + d / MAX_DOSE * (right - left);
  const y = (d, n) => top - calculateSurvival(alpha, beta, d, n).log10Survival / decades * (bottom - top);
  const curve = n => Array.from({ length: 121 }, (_, i) => {
    const d = MAX_DOSE * i / 120;
    return `${i === 0 ? 'M' : 'L'}${x(d).toFixed(2)} ${y(d, n).toFixed(2)}`;
  }).join(' ');
  const ticks = Array.from({ length: decades + 1 }, (_, i) => i)
    .filter(i => decades <= 6 || i % 2 === 0 || i === decades);
  const { single, fractionated } = compareSurvival(alpha, beta, dose, fractions);
  return (
    <div className="border rounded p-2 mb-3">
      <svg viewBox="0 0 500 310" width="100%" role="img"
        aria-label={`Logarithmic survival curve. At ${dose} Gy, single exposure survival is ${formatSurvival(single.survival)}, and ${fractions} equal fractions give ${formatSurvival(fractionated.survival)}.`}>
        {ticks.map(i => (
          <g key={i}>
            <line x1={left} x2={right} y1={top + i / decades * (bottom - top)} y2={top + i / decades * (bottom - top)} stroke="#adb5bd" strokeDasharray="3 4" />
            <text x={left - 9} y={top + i / decades * (bottom - top) + 4} textAnchor="end" fontSize="12" fill="#495057">
              {i === 0 ? '1' : <tspan>10<tspan baselineShift="super" fontSize="9">−{i}</tspan></tspan>}
            </text>
          </g>
        ))}
        {[0, 2, 4, 6, 8, 10, 12].map(d => (
          <g key={d}>
            <line x1={x(d)} x2={x(d)} y1={bottom} y2={bottom + 5} stroke="#495057" />
            <text x={x(d)} y={bottom + 20} textAnchor="middle" fontSize="12" fill="#495057">{d}</text>
          </g>
        ))}
        <path d={`M${left} ${top} V${bottom} H${right}`} fill="none" stroke="#495057" strokeWidth="1.4" />
        <line x1={x(dose)} x2={x(dose)} y1={top} y2={bottom} stroke="#6c757d" strokeDasharray="4 4" />
        <path d={curve(1)} stroke="#dc3545" strokeWidth="3.2" fill="none" strokeLinejoin="round" />
        <path d={curve(fractions)} stroke="#007bff" strokeWidth="2.7" strokeDasharray="7 4" fill="none" strokeLinejoin="round" />
        <circle cx={x(dose)} cy={y(dose, 1)} r="6" fill="#dc3545" stroke="white" strokeWidth="1.2" />
        <circle cx={x(dose)} cy={y(dose, fractions)} r="4.5" fill="#007bff" stroke="white" strokeWidth="1.2" />
        <text x={(left + right) / 2} y="301" textAnchor="middle" fontSize="13" fill="#343a40">Total radiation dose (Gy)</text>
        <text transform="translate(16 141) rotate(-90)" textAnchor="middle" fontSize="13" fill="#343a40">Surviving fraction (log scale)</text>
      </svg>
      <div className="d-flex flex-wrap justify-content-center small">
        <span className="text-danger mr-3">━ Single exposure</span>
        <span className="text-primary">┄ {fractions} equal {fractions === 1 ? 'fraction' : 'fractions'}</span>
      </div>
      <p className="small text-muted mt-2 mb-0">Each curve point represents a separate regimen with the indicated total dose and fixed number of fractions. The vertical axis automatically expands to show very low survival. This is not a time-course plot.</p>
    </div>
  );
}

function SurvivalResults({ state }) {
  const { single, fractionated, survivalRatio } = compareSurvival(state.alpha, state.beta, state.dose, state.fractions);
  return (
    <div className="border rounded p-3 mb-3" aria-live="polite" aria-atomic="true">
      <Row className="mb-3">
        <Col xs={6}><small>α/β ratio</small><h4 className="mb-0">{formatRatio(single.alphaBeta)}</h4></Col>
        <Col xs={6}><small>Dose per fraction</small><h4 className="mb-0">{fractionated.dosePerFraction.toFixed(2)} Gy</h4></Col>
      </Row>
      <Row className="mb-3">
        <Col xs={6}><small>Single-exposure survival</small><h4 className="text-danger mb-0">{formatSurvival(single.survival)}</h4></Col>
        <Col xs={6}><small>Fractionated survival</small><h4 className="text-primary mb-0">{formatSurvival(fractionated.survival)}</h4></Col>
      </Row>
      <h5>Relative Clonogenic Survival</h5>
      <div className="d-flex justify-content-between"><small>Single exposure</small><small>{formatSurvival(single.survival)}</small></div>
      <ProgressBar variant="danger" now={100 / survivalRatio} className="mb-2" aria-label="Single exposure survival relative to fractionated survival" />
      <div className="d-flex justify-content-between"><small>Fractionated exposure</small><small>{formatSurvival(fractionated.survival)}</small></div>
      <ProgressBar variant="primary" now={100} className="mb-2" aria-label="Fractionated survival reference" />
      <p className="small">The fractionated regimen leaves <strong>{formatFold(survivalRatio)}×</strong> as many surviving clonogens as the single exposure. Bars are normalized to fractionated survival, not absolute survival.</p>
      <h5>Components of Log Cell Kill (−ln S)</h5>
      <Table size="sm" responsive className="small mb-2">
        <thead><tr><th scope="col">Component</th><th scope="col">Single</th><th scope="col">Fractionated</th></tr></thead>
        <tbody>
          <tr><th scope="row">Linear (αD)</th><td>{single.linear.toFixed(3)}</td><td>{fractionated.linear.toFixed(3)}</td></tr>
          <tr><th scope="row">Quadratic (βD²/n)</th><td>{single.quadratic.toFixed(3)}</td><td>{fractionated.quadratic.toFixed(3)}</td></tr>
          <tr><th scope="row">Total (−ln S)</th><td>{single.logKill.toFixed(3)}</td><td>{fractionated.logKill.toFixed(3)}</td></tr>
        </tbody>
      </Table>
      <p className="small text-muted mb-0">At fixed total dose, increasing the number of equal fractions leaves the linear term unchanged and reduces the quadratic term in proportion to 1/n, assuming complete repair.</p>
    </div>
  );
}

export default function ClonogenicCellSurvivalPage() {
  const [state, setState] = useState(DEFAULTS);
  const [resetKey, setResetKey] = useState(0);
  const update = (field, value) => setState(previous => ({ ...previous, [field]: value }));
  const applyPreset = (alpha, beta) => {
    setState(previous => ({ ...previous, alpha, beta }));
    setResetKey(k => k + 1);
  };
  return (
    <div>
      <Row>
        <Col xs={12} md={6}>
          <h1>Clonogenic Cell Survival</h1>
          <p>Radiation can destroy a cell's capacity to reproduce even if it remains metabolically active. A clonogenic survival assay measures the fraction of irradiated cells that retain the ability to form colonies, normalized to unirradiated controls. Loss of clonogenicity is a key endpoint in radiobiology.</p>
          <h2>The Linear-Quadratic Model</h2>
          <p>The linear-quadratic (LQ) model describes the surviving fraction after a radiation dose. Its two coefficients describe the initial slope and curvature of a survival curve on a logarithmic scale.</p>
          <MathJax.Provider>
            <div className="text-center mb-3"><MathJax.Node formula={'S=e^{-(\\alpha D+\\beta D^2)}'} /></div>
            <div className="text-center mb-3"><MathJax.Node formula={'-\\ln S=\\alpha D+\\beta D^2'} /></div>
          </MathJax.Provider>
          <dl>
            <dt>α (Gy⁻¹)</dt><dd>Linear coefficient: governs the initial slope of the log-survival curve.</dd>
            <dt>β (Gy⁻²)</dt><dd>Quadratic coefficient: governs the curvature as dose increases.</dd>
            <dt>α/β (Gy)</dt><dd>Dose at which the two components contribute equally, for positive α and β. A lower ratio implies greater relative sensitivity to fraction size, not necessarily greater absolute radiosensitivity.</dd>
            <dt>S</dt><dd>Clonogenic surviving fraction, from 0 to 1. This is not the probability of curing a tumor or a measure of immediate cell death.</dd>
          </dl>
          <h2>Fractionation and Repair</h2>
          <p>If a total dose D is divided into n equal fractions of size d, and sublethal damage is fully repaired between exposures, surviving fractions multiply. The linear contribution is unchanged while the quadratic contribution decreases.</p>
          <MathJax.Provider>
            <div className="text-center mb-3"><MathJax.Node formula={'d=\\frac{D}{n}'} /></div>
            <div className="text-center mb-3"><MathJax.Node formula={'S_n=(e^{-(\\alpha d+\\beta d^2)})^n'} /></div>
            <div className="text-center mb-3"><MathJax.Node formula={'S_n=e^{-(\\alpha D+\\beta D^2/n)}'} /></div>
          </MathJax.Provider>
          <h2>The Bigger Picture</h2>
          <p>Late-responding normal tissues often have a low α/β ratio, while most head and neck squamous cell carcinomas are conventionally modeled with a higher ratio. Smaller fractions can preferentially spare low α/β tissues, allowing clinicians to improve the therapeutic ratio with an appropriately selected total dose. Fractionation also spares tumor cells in this simplified repair-only model; clinical outcomes additionally depend on reoxygenation, redistribution, repopulation, intrinsic sensitivity and other factors.</p>
          <p>The illustrative presets are not measured coefficients for a specific patient or tissue. The α/β ratio alone cannot determine absolute survival: multiplying both coefficients by the same factor preserves their ratio but changes the survival curve.</p>
          <h3>Take it Further</h3>
          <ul>
            <li>Set β to zero. Why do the single-exposure and fractionated curves overlap?</li>
            <li>With α and β fixed, compare one 6 Gy exposure with three 2 Gy fractions. Which component of log cell kill changes?</li>
            <li>Compare α = 0.30, β = 0.030 with α = 0.60, β = 0.060. Both ratios are 10 Gy. Are the survival curves identical?</li>
            <li>At the same total dose and fraction count, compare the high and low α/β presets. Which has a larger proportional reduction in log cell kill? Why is this distinct from absolute survival?</li>
          </ul>
        </Col>
        <Col xs={12} md={6}>
          <p>Adjust the coefficients, total dose and fraction count to compare clonogenic survival after one exposure versus multiple equal fractions.</p>
          <SurvivalCurve {...state} />
          <Form onSubmit={e => e.preventDefault()}>
            <div key={resetKey}>
              <SurvivalRange id="survival-alpha" label="Alpha (α), Gy⁻¹" value={state.alpha} min={0} max={0.8} step={0.01} variant="primary" onChange={v => update('alpha', v)} />
              <SurvivalRange id="survival-beta" label="Beta (β), Gy⁻²" value={state.beta} min={0} max={0.1} step={0.005} variant="primary" onChange={v => update('beta', v)} />
              <div className="mb-3 d-flex flex-wrap">
                {PRESETS.map(p => <Button key={p.label} type="button" size="sm" className="mr-1 mb-1" variant={state.alpha === p.alpha && state.beta === p.beta ? 'dark' : 'outline-secondary'} onClick={() => applyPreset(p.alpha, p.beta)}>{p.label}</Button>)}
                <Button type="button" size="sm" className="mr-1 mb-1" variant={state.beta === 0 ? 'dark' : 'outline-secondary'} onClick={() => applyPreset(state.alpha, 0)}>Linear only (β = 0)</Button>
              </div>
              <SurvivalRange id="survival-dose" label="Total radiation dose (Gy)" value={state.dose} min={0} max={MAX_DOSE} step={0.5} onChange={v => update('dose', v)} />
              <SurvivalRange id="survival-fractions" label="Number of equal fractions" value={state.fractions} min={1} max={12} step={1} onChange={v => update('fractions', v)} />
            </div>
          </Form>
          {state.dose > 8 && <Alert variant="warning" className="small">The single-exposure comparison exceeds 8 Gy. Predictions from the LQ model at high doses per fraction are uncertain; treat this as an illustrative extrapolation, not a clinical prescription.</Alert>}
          <SurvivalResults state={state} />
          <Button type="button" variant="dark" onClick={() => { setState(DEFAULTS); setResetKey(k => k + 1); }}>Reset</Button>
          <p className="text-muted mt-3"><small>Educational model only. Assumes equal fraction sizes, complete interfraction repair, constant α and β, and no repopulation or oxygenation changes. Neither predicted clonogenic survival nor log cell kill directly predicts clinical tumor control or normal tissue complications.</small></p>
        </Col>
      </Row>
      <hr />
      <h5>References</h5>
      <ol className="small pl-4">
        <li>Husain ZA, St John M. Radiotherapy principles in head and neck cancer: radiation physics, radiobiology, and clinical principles. In: <em>Cummings Otolaryngology: Head and Neck Surgery</em>. 8th ed. Elsevier; 2026:1112–1132.e4.</li>
        <li><a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC5956964/" target="_blank" rel="noopener noreferrer">The alfa and beta of tumours: a review of parameters of the linear-quadratic model, derived from clinical radiotherapy studies.</a></li>
        <li><a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC6543639/" target="_blank" rel="noopener noreferrer">Modeling the effect of intratumoral heterogeneity of radiosensitivity on tumor response over the course of fractionated radiation therapy.</a></li>
        <li><a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC11969940/" target="_blank" rel="noopener noreferrer">Mathematical modeling in radiotherapy for cancer: a comprehensive narrative review.</a></li>
      </ol>
    </div>
  );
}
