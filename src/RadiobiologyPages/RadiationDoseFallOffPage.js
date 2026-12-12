import React, { useState } from 'react';
import { Alert, Button, Col, Form, InputGroup, Row, Table } from 'react-bootstrap';
import RangeSlider from 'react-bootstrap-range-slider';
import 'react-bootstrap-range-slider/dist/react-bootstrap-range-slider.css';
import MathJax from 'react-mathjax';

const DEFAULTS = { distance: 2, referenceRate: 1, dwellTime: 5, angle: -Math.PI / 5 };
const MIN_DISTANCE = 0.5;
const MAX_DISTANCE = 5;
const CONTOURS = [
  { percent: 5, color: '#dbeafe' }, { percent: 10, color: '#93c5fd' },
  { percent: 25, color: '#fde68a' }, { percent: 100, color: '#fb923c' },
  { percent: 400, color: '#dc2626' },
];

// Reference rate is the modeled absorbed dose rate at 1 cm, not activity in Bq.
export function calculateDoseFalloff(distance, referenceRate = 1, dwellTime = 5) {
  if (![distance, referenceRate, dwellTime].every(Number.isFinite) ||
      distance < MIN_DISTANCE || referenceRate < 0 || dwellTime < 0) {
    throw new RangeError('Distance must be at least 0.5 cm; rate and time must be nonnegative finite numbers.');
  }
  const relative = 1 / (distance * distance);
  const doseRate = referenceRate * relative;
  return { relative, relativePercent: 100 * relative, doseRate,
    dose: doseRate * dwellTime, referenceDose: referenceRate * dwellTime };
}

export function isodoseRadius(percent) {
  if (!Number.isFinite(percent) || percent <= 0) throw new RangeError('Contour percentage must be positive and finite.');
  return Math.sqrt(100 / percent);
}

function DoseRange({ id, label, value, onChange, min, max, step, variant = 'dark' }) {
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

function DoseField({ state, onPointChange }) {
  const cx = 190, cy = 178, scale = 29;
  const px = cx + state.distance * scale * Math.cos(state.angle);
  const py = cy + state.distance * scale * Math.sin(state.angle);
  const movePoint = e => {
    const svg = e.currentTarget;
    const matrix = svg.getScreenCTM();
    if (!matrix) return;
    const p = svg.createSVGPoint();
    p.x = e.clientX; p.y = e.clientY;
    const local = p.matrixTransform(matrix.inverse());
    const dx = local.x - cx, dy = local.y - cy;
    const radius = Math.hypot(dx, dy) / scale;
    if (radius > MAX_DISTANCE) return;
    onPointChange(Math.max(MIN_DISTANCE, Math.min(MAX_DISTANCE, Math.round(radius * 10) / 10)),
      radius === 0 ? state.angle : Math.atan2(dy, dx));
  };
  return (
    <div className="border rounded p-2 mb-3">
      <h5 className="text-center">Radiation Dose Distribution</h5>
      <svg viewBox="0 0 380 365" width="100%" role="img" onClick={movePoint}
        style={{ cursor: 'crosshair', display: 'block' }}
        aria-label={`Point-source dose field. Selected tissue is ${state.distance.toFixed(1)} cm from the source. Use the distance slider for keyboard control.`}>
        <title>Click inside the field to relocate the tissue point</title>
        <rect x="45" y="33" width="290" height="290" rx="5" fill="#f1f5f9" />
        <circle cx={cx} cy={cy} r={5 * scale} fill="#e8f1fa" stroke="#adb5bd" />
        {CONTOURS.map(c => <circle key={c.percent} cx={cx} cy={cy} r={scale * isodoseRadius(c.percent)} fill={c.color} stroke="#fff" strokeWidth="1" />)}
        <circle cx={cx} cy={cy} r={MIN_DISTANCE * scale} fill="#e9ecef" stroke="#dc2626" strokeWidth="2" strokeDasharray="3 2" />
        <line x1={cx} y1={cy} x2={cx + 5 * scale} y2={cy} stroke="#64748b" strokeDasharray="3 3" />
        {[1,2,3,4,5].map(r => <g key={r}>
          <line x1={cx + r * scale} x2={cx + r * scale} y1={cy - 3} y2={cy + 3} stroke="#475569" />
          <text x={cx + r * scale} y={cy + 16} textAnchor="middle" fontSize="10" fill="#334155">{r}</text>
        </g>)}
        <line x1={cx} y1={cy} x2={px} y2={py} stroke="#172554" strokeWidth="1.6" strokeDasharray="4 3" />
        <circle cx={cx} cy={cy} r="5" fill="#581c87" stroke="white" />
        <circle cx={px} cy={py} r="6" fill="white" stroke="#172554" strokeWidth="2" />
        <text x={Math.max(28, Math.min(352, px))} y={py - 11} textAnchor="middle" fontSize="11" fontWeight="bold" fill="#172554">Tissue</text>
        <path d={`M${cx - 4} ${cy + 5} L120 245 H89`} fill="none" stroke="#581c87" />
        <text x="87" y="259" textAnchor="middle" fontSize="11" fill="#581c87">Point source</text>
        <path d="M175 338 H204 M175 334 V342 M204 334 V342" stroke="#343a40" strokeWidth="1.5" />
        <text x="189.5" y="356" textAnchor="middle" fontSize="11" fill="#343a40">1 cm</text>
      </svg>
      <div className="d-flex flex-wrap justify-content-center small">
        {[...CONTOURS].reverse().map(c => <span key={c.percent} className="mr-2 mb-1">
          <span style={{ display: 'inline-block', width: 12, height: 12, background: c.color, border: '1px solid #adb5bd', verticalAlign: 'middle' }} /> {c.percent}%
        </span>)}
      </div>
      <p className="small text-muted mb-1">Click inside the circular field or use the distance slider to relocate the tissue point. Contours are percentages of the reference dose rate at 1 cm. The gray core (r &lt; 0.5 cm) is excluded from quantitative modeling.</p>
      <p className="small text-muted mb-0">Changing source output or dwell time changes absolute dose, not the geometry of these normalized contours.</p>
    </div>
  );
}

function FalloffCurve({ distance }) {
  const left = 62, right = 478, top = 22, bottom = 222;
  const x = r => left + (r - MIN_DISTANCE) / (MAX_DISTANCE - MIN_DISTANCE) * (right - left);
  const y = p => bottom - p / 400 * (bottom - top);
  const path = Array.from({ length: 181 }, (_, i) => {
    const r = MIN_DISTANCE + i / 180 * (MAX_DISTANCE - MIN_DISTANCE);
    return `${i === 0 ? 'M' : 'L'}${x(r).toFixed(2)} ${y(100 / (r * r)).toFixed(2)}`;
  }).join(' ');
  const percent = 100 / (distance * distance);
  return <div className="border rounded p-2 mb-3">
    <h5 className="text-center">Inverse Square Dose Falloff</h5>
    <svg viewBox="0 0 500 276" width="100%" role="img" aria-label={`Inverse square curve. At ${distance} cm the relative dose rate is ${percent.toFixed(1)} percent.`}>
      {[0,100,200,300,400].map(p => <g key={p}>
        <line x1={left} x2={right} y1={y(p)} y2={y(p)} stroke="#adb5bd" strokeDasharray="3 4" />
        <text x={left - 8} y={y(p) + 4} fontSize="12" fill="#495057" textAnchor="end">{p}%</text>
      </g>)}
      {[.5,1,2,3,4,5].map(r => <g key={r}><line x1={x(r)} x2={x(r)} y1={bottom} y2={bottom + 5} stroke="#495057" />
        <text x={x(r)} y={bottom + 19} fontSize="12" textAnchor="middle" fill="#495057">{r}</text></g>)}
      <path d={`M${left} ${top} V${bottom} H${right}`} fill="none" stroke="#495057" />
      <path d={path} stroke="#007bff" strokeWidth="3" fill="none" />
      <path d={`M${x(distance)} ${bottom} V${y(percent)} H${left}`} stroke="#dc3545" strokeDasharray="4 3" fill="none" />
      <circle cx={x(distance)} cy={y(percent)} r="5" fill="#dc3545" stroke="white" />
      <text x={(left + right) / 2} y="266" fontSize="13" fill="#343a40" textAnchor="middle">Distance from source (cm)</text>
      <text transform="translate(16 122) rotate(-90)" textAnchor="middle" fontSize="12" fill="#343a40">Relative dose rate</text>
    </svg>
  </div>;
}

function DoseResults({ state }) {
  const result = calculateDoseFalloff(state.distance, state.referenceRate, state.dwellTime);
  return <div className="border rounded p-3 mb-3" aria-live="polite">
    <Row className="mb-3">
      <Col xs={6}><small>Relative dose rate</small><h4 className="text-primary">{result.relativePercent.toFixed(1)}%</h4></Col>
      <Col xs={6}><small>Dose rate at tissue</small><h4>{result.doseRate.toFixed(3)} Gy/min</h4></Col>
      <Col xs={6}><small>Reference dose at 1 cm</small><h4>{result.referenceDose.toFixed(2)} Gy</h4></Col>
      <Col xs={6}><small>Absorbed dose at tissue</small><h4 className="text-danger">{result.dose.toFixed(2)} Gy</h4></Col>
    </Row>
    <h5>Isodose Reference Values</h5>
    <Table size="sm" responsive className="small mb-1">
      <thead><tr><th scope="col">Contour</th><th scope="col">Radius (cm)</th><th scope="col">Dose (Gy)</th></tr></thead>
      <tbody>{[...CONTOURS].reverse().map(c => <tr key={c.percent}>
        <th scope="row">{c.percent}%</th><td>{isodoseRadius(c.percent).toFixed(2)}</td><td>{(result.referenceDose * c.percent / 100).toFixed(2)}</td>
      </tr>)}</tbody>
    </Table>
    <p className="small text-muted mb-0">Percentages describe the normalized geometric field even at zero dwell time, when the absorbed dose is zero.</p>
  </div>;
}

export default function RadiationDoseFalloffPage() {
  const [state, setState] = useState(DEFAULTS);
  const [resetKey, setResetKey] = useState(0);
  const update = (field, value) => setState(previous => ({ ...previous, [field]: value }));
  const move = (distance, angle) => {
    setState(previous => ({ ...previous, distance, angle }));
    setResetKey(k => k + 1);
  };
  return <div>
    <Row>
      <Col xs={12} md={6}>
        <h1>Radiation Dose Falloff</h1>
        <p>Radiation from an ideal isotropic point source spreads outward in all directions. As the distance from the source increases, the same emitted energy is distributed over a larger spherical surface. The geometric component of dose rate therefore decreases rapidly with distance.</p>
        <h2>The Inverse Square Law</h2>
        <p>The area of a sphere increases with the square of its radius. Neglecting attenuation and scattering, the relative dose rate follows the inverse square law.</p>
        <MathJax.Provider>
          <div className="text-center mb-3"><MathJax.Node formula={'A=4\\pi r^2'} /></div>
          <div className="text-center mb-3"><MathJax.Node formula={'\\dot D(r)=\\dot D_{ref}\\left(\\frac{r_{ref}}{r}\\right)^2'} /></div>
          <div className="text-center mb-3"><MathJax.Node formula={'D(r)=\\dot D(r)t'} /></div>
        </MathJax.Provider>
        <dl>
          <dt>r (cm)</dt><dd>Distance from the center of the source.</dd>
          <dt>Reference distance</dt><dd>Fixed at 1 cm in this simulation.</dd>
          <dt>Reference dose rate (Gy/min)</dt><dd>Modeled absorbed dose per minute at 1 cm, used as a proxy for source output. It is not radioactive activity in becquerels or clinical air-kerma strength.</dd>
          <dt>t (min)</dt><dd>Time the source remains at a fixed location (dwell time), assuming constant output.</dd>
          <dt>D (Gy)</dt><dd>Modeled absorbed physical dose, not BED or EQD2.</dd>
        </dl>
        <h2>Distance and Dose</h2>
        <Table size="sm" responsive>
          <thead><tr><th scope="col">Distance</th><th scope="col">Relative dose rate</th></tr></thead>
          <tbody>{[0.5,1,2,3,4,5].map(r => <tr key={r}><td>{r} cm</td><td>{(100 / (r * r)).toFixed(1)}%</td></tr>)}</tbody>
        </Table>
        <p>Doubling the distance reduces the dose rate to one quarter. Tripling it reduces dose rate to one ninth. In contrast, doubling the dwell time doubles the accumulated dose at every location without changing the dose rate.</p>
        <h2>Clinical Application: Brachytherapy</h2>
        <p>Brachytherapy places a radioactive source within or close to a target, exploiting steep spatial dose gradients. In high-dose-rate brachytherapy, remote afterloading allows a source to step through an applicator. Different dwell positions and dwell times can shape the combined dose distribution. The resulting dose is the sum of contributions from all dwell positions.</p>
        <p>In head and neck oncology, this may be useful in selected lip and oral tongue tumors, localized boosts and salvage re-irradiation. Accurate catheter placement matters because even small changes in source-to-tissue distance can substantially alter dose. Nearby normal structures may still receive high doses.</p>
        <h2>Radiation Protection</h2>
        <p>Distance and exposure time are two of the basic principles of radiation protection, along with shielding. This geometric model illustrates distance and time, but does not model shielding or occupational exposure limits.</p>
        <h3>Take it Further</h3>
        <ul>
          <li>Move the tissue from 1 cm to 2 cm. What happens to dose rate? How much longer would a source need to dwell to deliver the original dose?</li>
          <li>Compare moving from 1 cm to 2 cm with moving from 3 cm to 4 cm. Are the absolute and proportional reductions identical?</li>
          <li>Double source output, then halve dwell time. What changes in dose rate, total dose and the relative contours?</li>
          <li>Why might accurate catheter placement be especially important close to a critical normal structure?</li>
        </ul>
      </Col>
      <Col xs={12} md={6}>
        <p>Adjust the source output, dwell time and tissue distance to explore the spatial distribution of dose around an idealized point source.</p>
        <DoseField state={state} onPointChange={move} />
        <Form onSubmit={e => e.preventDefault()}>
          <div key={resetKey}>
            <DoseRange id="falloff-distance" label="Distance from source (cm)" value={state.distance} min={0.5} max={5} step={0.1} variant="primary" onChange={v => update('distance',v)} />
            <div className="d-flex flex-wrap mb-3">{[.5,1,2,3,4,5].map(r => <Button key={r} type="button" size="sm" className="mr-1 mb-1" variant={state.distance === r ? 'dark' : 'outline-secondary'} onClick={() => move(r,state.angle)}>{r} cm</Button>)}</div>
            <DoseRange id="falloff-rate" label="Reference dose rate at 1 cm (Gy/min)" value={state.referenceRate} min={0.1} max={10} step={0.1} onChange={v => update('referenceRate',v)} />
            <DoseRange id="falloff-time" label="Dwell time (min)" value={state.dwellTime} min={0} max={10} step={0.5} onChange={v => update('dwellTime',v)} />
          </div>
        </Form>
        <DoseResults state={state} />
        <FalloffCurve distance={state.distance} />
        <Button type="button" variant="outline-secondary" block onClick={() => { setState(DEFAULTS); setResetKey(k => k + 1); }}>Reset</Button>
        <Alert variant="secondary" className="small mt-3">Educational point-source approximation only. Clinical brachytherapy dosimetry accounts for finite source geometry, anisotropy, attenuation and scatter. This does not model tissue heterogeneity, decay, multiple dwell positions or biological effect, and must not be used for treatment planning or radiation safety calculations.</Alert>
      </Col>
    </Row>
    <hr />
    <h3>References</h3>
    <ol className="small">
      <li>Husain ZA, St John M. Radiotherapy principles in head and neck cancer: radiation physics, radiobiology, and clinical principles. In: <em>Cummings Otolaryngology: Head and Neck Surgery</em>. 8th ed. Elsevier; 2026:1112–1132.e4.</li>
      <li><a href="https://doi.org/10.1120/jacmp.v2i2.2615" target="_blank" rel="noopener noreferrer">Geometry function of a linear brachytherapy source.</a> J Appl Clin Med Phys. 2001;2(2). Explains the point-source inverse-square approximation.</li>
      <li><a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC11812136/" target="_blank" rel="noopener noreferrer">Development of GUI-based simple independent dose calculation software without DICOM data transfer for high-dose-rate brachytherapy.</a> Background on clinical TG-43 dose calculation factors.</li>
    </ol>
  </div>;
}
