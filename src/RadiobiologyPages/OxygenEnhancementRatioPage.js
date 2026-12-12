import React, { useState } from 'react';
import { Button, Col, Form, InputGroup, ProgressBar, Row } from 'react-bootstrap';
import RangeSlider from 'react-bootstrap-range-slider';
import 'react-bootstrap-range-slider/dist/react-bootstrap-range-slider.css';
import MathJax from 'react-mathjax';

const DEFAULTS = { oxygen: 3, maximum: 3, dose: 2 };
const HALF_MAX = 3; // mmHg; half of the enhancement above anoxia
const OXYGEN_PRESETS = [
  { label: 'Anoxia', value: 0 },
  { label: 'Severe hypoxia', value: 1 },
  { label: 'Half-maximal', value: 3 },
  { label: 'Well oxygenated', value: 40 },
];

// D(0)/D(p) for the same biological endpoint; simple saturating model.
export function oxygenEnhancement(oxygen, maximum = 3, halfMax = HALF_MAX) {
  if (![oxygen, maximum, halfMax].every(Number.isFinite) ||
      oxygen < 0 || maximum < 1 || halfMax <= 0) {
    throw new RangeError('Oxygen must be nonnegative, maximum OER >= 1, and halfMax > 0.');
  }
  return 1 + (maximum - 1) * oxygen / (oxygen + halfMax);
}

// Assumes a dose-independent oxygen modification factor, normalized to
// the asymptotic oxygenated reference, not a finite pO2 or clinical BED.
export function calculateOxygenEffect(oxygen, maximum, dose, halfMax = HALF_MAX) {
  if (!Number.isFinite(dose) || dose < 0) throw new RangeError('Dose must be nonnegative.');
  const oer = oxygenEnhancement(oxygen, maximum, halfMax);
  const relative = oer / maximum;
  return { oer, relative, equivalentDose: dose * relative, matchingDose: dose / relative };
}

function OxygenRange({ id, label, value, onChange, min, max, step, variant = 'dark' }) {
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

function OxygenCurve({ oxygen, maximum }) {
  const left = 54, right = 476, top = 22, bottom = 238;
  const x = p => left + p / 60 * (right - left);
  const y = v => bottom - (v - 1) / 2.5 * (bottom - top);
  const oer = oxygenEnhancement(oxygen, maximum);
  const path = Array.from({ length: 241 }, (_, i) => {
    const p = i / 4;
    return `${i === 0 ? 'M' : 'L'}${x(p).toFixed(2)} ${y(oxygenEnhancement(p, maximum)).toFixed(2)}`;
  }).join(' ');
  return (
    <div className="border rounded p-2 mb-3">
      <svg viewBox="0 0 500 286" width="100%" role="img"
        aria-label={`Oxygen enhancement curve. At ${oxygen} mmHg, OER is ${oer.toFixed(2)} relative to anoxia. Maximum OER ${maximum}.`}>
        <rect x={left} y={top} width={x(3) - left} height={bottom - top} fill="#dc3545" opacity="0.10" />
        <rect x={x(20)} y={top} width={right - x(20)} height={bottom - top} fill="#28a745" opacity="0.08" />
        {[1, 1.5, 2, 2.5, 3, 3.5].map(v => (
          <g key={v}>
            <line x1={left} x2={right} y1={y(v)} y2={y(v)} stroke="#adb5bd" strokeDasharray="3 4" />
            <text x={left - 9} y={y(v) + 4} textAnchor="end" fontSize="12" fill="#495057">{v.toFixed(1)}</text>
          </g>
        ))}
        {[0, 10, 20, 30, 40, 50, 60].map(v => (
          <g key={v}>
            <line x1={x(v)} x2={x(v)} y1={bottom} y2={bottom + 5} stroke="#495057" />
            <text x={x(v)} y={bottom + 19} textAnchor="middle" fontSize="12" fill="#495057">{v}</text>
          </g>
        ))}
        <path d={`M${left} ${top} V${bottom} H${right}`} fill="none" stroke="#495057" strokeWidth="1.4" />
        <line x1={left} x2={right} y1={y(maximum)} y2={y(maximum)} stroke="#6c757d" strokeDasharray="6 4" />
        <path d={path} fill="none" stroke="#007bff" strokeWidth="3" strokeLinejoin="round" />
        <path d={`M${x(oxygen)} ${bottom} V${y(oer)} H${left}`} fill="none" stroke="#dc3545" strokeDasharray="4 3" />
        <circle cx={x(oxygen)} cy={y(oer)} r="5.5" fill="#dc3545" stroke="white" strokeWidth="1.5" />
        <text x={(left + right) / 2} y="280" textAnchor="middle" fontSize="13" fill="#343a40">Tissue oxygen tension (mmHg)</text>
        <text transform="translate(15 130) rotate(-90)" textAnchor="middle" fontSize="13" fill="#343a40">OER relative to anoxia</text>
      </svg>
      <div className="d-flex flex-wrap justify-content-center small">
        <span className="text-primary mr-3">━ OER curve</span>
        <span className="text-danger mr-3">● Selected pO₂</span>
        <span className="text-muted">┄ Maximum OER</span>
      </div>
      <p className="small text-muted mt-2 mb-0">Shaded areas highlight severe hypoxia (0–3 mmHg) and the near-saturation region (20–60 mmHg). Boundaries are illustrative, not universal clinical thresholds.</p>
    </div>
  );
}

export default function OxygenEnhancementPage() {
  const [state, setState] = useState(DEFAULTS);
  const [resetKey, setResetKey] = useState(0);
  const update = (field, value) => setState(previous => ({ ...previous, [field]: value }));
  const selectOxygen = value => {
    update('oxygen', value);
    setResetKey(k => k + 1);
  };
  const result = calculateOxygenEffect(state.oxygen, state.maximum, state.dose);
  return (
    <div>
      <Row>
        <Col xs={12} md={6}>
          <h1>Oxygen Enhancement Ratio</h1>
          <p>Oxygen increases the biological effectiveness of ionizing radiation. Hypoxic cells are generally more resistant to low linear energy transfer (LET) radiation, such as conventional photon radiation.</p>
          <h2>The Oxygen Fixation Hypothesis</h2>
          <p>Radiation creates DNA radicals directly and through reactions involving water. Oxygen can react with DNA radicals, making some chemical damage less readily reversible. Without oxygen, a proportion of these radical lesions may undergo chemical restitution.</p>
          <h2>Oxygen Tension and Radiosensitivity</h2>
          <p>The oxygen enhancement ratio compares doses that produce the same biological endpoint. Here, the reference is anoxia (zero oxygen tension). The enhancement rises rapidly at low oxygen tensions and approaches a plateau as oxygenation increases.</p>
          <MathJax.Provider>
            <div className="text-center mb-3"><MathJax.Node formula={'OER(p)=\\frac{D(0)}{D(p)}'} /></div>
            <div className="text-center mb-3"><MathJax.Node formula={'OER(p)=1+\\frac{(OER_{max}-1)p}{p+K}'} /></div>
            <div className="text-center mb-3"><MathJax.Node formula={'D_{eq}=D\\frac{OER(p)}{OER_{max}}'} /></div>
          </MathJax.Provider>
          <dl>
            <dt>p</dt><dd>Tissue oxygen partial pressure (mmHg), not pulse oximetry.</dd>
            <dt>OER<sub>max</sub></dt><dd>Maximum oxygen enhancement; commonly about 2.5–3 for photons.</dd>
            <dt>K</dt><dd>Oxygen tension at half the enhancement above anoxia; set to 3 mmHg in this model.</dd>
            <dt>D<sub>eq</sub></dt><dd>Illustrative dose under maximally oxygenated conditions that would produce the same modeled effect as the selected physical dose D.</dd>
          </dl>
          <h2>The Bigger Picture</h2>
          <p>Solid tumors can contain chronically hypoxic regions because oxygen must diffuse from blood vessels, or acutely hypoxic regions because blood flow fluctuates. Fractionation can give surviving tumor cells opportunities to reoxygenate, making them more sensitive to later fractions.</p>
          <p>High-LET radiation deposits energy densely and produces complex DNA damage that is less dependent on oxygen. A smaller maximum OER demonstrates reduced oxygen dependence, but this control is not a calibrated LET-to-OER conversion.</p>
          <h3>Take it Further</h3>
          <ul>
            <li>Compare increasing oxygen tension from 0 to 3 mmHg with increasing it from 30 to 33 mmHg. Which produces a larger change in OER?</li>
            <li>Set maximum OER to 1. What happens to the curve, regardless of oxygen tension?</li>
            <li>At the same physical dose, compare anoxia with well-oxygenated tissue. How might reoxygenation between fractions improve tumor control?</li>
          </ul>
        </Col>
        <Col xs={12} md={6}>
          <p>Adjust oxygen tension, maximum OER, and the physical dose to explore oxygen-dependent radiation response. The curve is normalized to anoxia, while equivalent dose is normalized to the maximally oxygenated reference.</p>
          <OxygenCurve oxygen={state.oxygen} maximum={state.maximum} />
          <Form onSubmit={e => e.preventDefault()}>
            <div key={resetKey}>
              <OxygenRange id="oer-oxygen" label="Tissue oxygen tension (mmHg)" value={state.oxygen} min={0} max={60} step={0.5} variant="primary" onChange={v => update('oxygen', v)} />
              <div className="mb-3 d-flex flex-wrap">
                {OXYGEN_PRESETS.map(preset => <Button key={preset.value} type="button" size="sm" className="mr-1 mb-1" variant={state.oxygen === preset.value ? 'dark' : 'outline-secondary'} onClick={() => selectOxygen(preset.value)}>{preset.label}</Button>)}
              </div>
              <OxygenRange id="oer-maximum" label="Maximum OER" value={state.maximum} min={1} max={3.5} step={0.1} onChange={v => update('maximum', v)} />
              <OxygenRange id="oer-dose" label="Physical radiation dose (Gy)" value={state.dose} min={0.5} max={10} step={0.5} onChange={v => update('dose', v)} />
            </div>
          </Form>
          <div className="border rounded p-3 mb-3" aria-live="polite" aria-atomic="true">
            <Row className="mb-3">
              <Col><small>OER relative to anoxia</small><h4 className="text-primary mb-0">{result.oer.toFixed(2)}</h4></Col>
              <Col><small>Relative dose effectiveness</small><h4 className="mb-0">{(100 * result.relative).toFixed(1)}%</h4></Col>
            </Row>
            <h5>Fully Oxygenated-Equivalent Dose</h5>
            <div className="d-flex justify-content-between"><small>Maximally oxygenated reference</small><small>{state.dose.toFixed(2)} Gy</small></div>
            <ProgressBar variant="success" now={100} className="mb-2" aria-label="Maximally oxygenated reference" />
            <div className="d-flex justify-content-between"><small>Selected oxygen tension</small><small>{result.equivalentDose.toFixed(2)} Gy</small></div>
            <ProgressBar variant="danger" now={100 * result.relative} className="mb-3" aria-label="Relative dose effectiveness" />
            <p className="small mb-0">In this simplified model, <strong>{result.matchingDose.toFixed(2)} Gy</strong> at the selected oxygen tension would produce the same effect as <strong>{state.dose.toFixed(2)} Gy</strong> under maximally oxygenated conditions.</p>
          </div>
          <Button type="button" variant="dark" onClick={() => { setState(DEFAULTS); setResetKey(k => k + 1); }}>Reset</Button>
          <p className="text-muted mt-3"><small>Educational model only; not a treatment-planning tool. Assumes a dose-independent OER and fixed tissue oxygenation. The equivalent dose is not BED or EQD₂, a survival probability, or a prediction of toxicity. Actual OER depends on dose, radiation quality, biological endpoint, and cell type. Do not use this model to escalate clinical doses.</small></p>
        </Col>
      </Row>
      <hr />
      <h5>References</h5>
      <ol className="small pl-4">
        <li>Husain ZA, St John M. Radiotherapy principles in head and neck cancer: radiation physics, radiobiology, and clinical principles. In: <em>Cummings Otolaryngology: Head and Neck Surgery</em>. 8th ed. Elsevier; 2026:1112–1132.e4.</li>
        <li><a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC4765087/" target="_blank" rel="noopener noreferrer">A mechanistic investigation of the oxygen fixation hypothesis and oxygen enhancement ratio.</a></li>
        <li><a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC3283483/" target="_blank" rel="noopener noreferrer">Theoretical analysis of the dose dependence of the oxygen enhancement ratio and its relevance for clinical applications.</a></li>
      </ol>
    </div>
  );
}
