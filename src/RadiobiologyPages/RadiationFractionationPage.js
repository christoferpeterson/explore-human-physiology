import React, { useState } from 'react';
import { Alert, Button, Col, Form, InputGroup, ProgressBar, Row } from 'react-bootstrap';
import RangeSlider from 'react-bootstrap-range-slider';
import 'react-bootstrap-range-slider/dist/react-bootstrap-range-slider.css';
import MathJax from 'react-mathjax';

const DEFAULTS = { total: 70, fractions: 35, tumorAB: 10, normalAB: 3 };
const PRESETS = [
  { label: 'Conventional (70 Gy / 35)', total: 70, fractions: 35 },
  { label: 'Hyperfractionated (81.6 Gy / 68)', total: 81.6, fractions: 68 },
  { label: 'Hypofractionated example (60 Gy / 20)', total: 60, fractions: 20 },
];

// Assumes complete repair between fractions; no time or volume correction.
export function calculateDose(total, fractions, ab) {
  if (![total, fractions, ab].every(Number.isFinite) || total <= 0 ||
      !Number.isInteger(fractions) || fractions <= 0 || ab <= 0) {
    throw new RangeError('Dose, integer fraction count and alpha/beta must be positive.');
  }
  const d = total / fractions;
  const bed = total * (1 + d / ab);
  const reference = total * (1 + 2 / ab);
  return { d, bed, reference, eqd2: bed / (1 + 2 / ab), change: 100 * (bed / reference - 1) };
}

// Local equivalent of Shared/RangeInput: supports fractional steps and
// an editable numeric field without changing the existing shared component.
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

function TissueResult({ name, ab, total, fractions, variant }) {
  const result = calculateDose(total, fractions, ab);
  const max = Math.max(result.bed, result.reference);
  const delta = result.change;
  return (
    <div className="border rounded p-3 mb-3">
      <h4 className={`text-${variant}`}>{name}</h4>
      <p className="text-muted mb-2">α/β = {ab} Gy</p>
      <Row className="mb-3">
        <Col><small>BED</small><h4>{result.bed.toFixed(1)} <small>Gy<sub>{ab}</sub></small></h4></Col>
        <Col><small>EQD<sub>2</sub></small><h4>{result.eqd2.toFixed(1)} <small>Gy</small></h4></Col>
      </Row>
      <div className="d-flex justify-content-between"><small>2 Gy reference BED</small><small>{result.reference.toFixed(1)}</small></div>
      <ProgressBar variant="secondary" now={100 * result.reference / max} className="mb-2" />
      <div className="d-flex justify-content-between"><small>Selected regimen BED</small><small>{result.bed.toFixed(1)}</small></div>
      <ProgressBar variant={variant} now={100 * result.bed / max} className="mb-2" />
      <strong className={`text-${variant}`}>{delta > 0 ? '+' : ''}{delta.toFixed(1)}%</strong>
      <small className="text-muted"> BED change vs. same total dose in 2 Gy fractions</small>
    </div>
  );
}

export default function RadiationFractionationPage() {
  const [state, setState] = useState(DEFAULTS);
  const [resetKey, setResetKey] = useState(0);
  const update = (field, value) => setState(previous => ({ ...previous, [field]: value }));
  const selectPreset = e => {
    if (e.target.value === '') return;
    const { total, fractions } = PRESETS[Number(e.target.value)];
    setState(previous => ({ ...previous, total, fractions }));
    setResetKey(previous => previous + 1);
  };
  const presetIndex = PRESETS.findIndex(p => p.total === state.total && p.fractions === state.fractions);
  const dose = state.total / state.fractions;
  return (
    <div>
      <Row>
        <Col xs={12} md={6}>
          <h1>Radiation Fractionation</h1>
          <p>Ionizing radiation damages DNA in malignant and normal cells. Fractionation divides the total dose into smaller exposures, allowing sublethal damage repair between treatments. The biological response depends on both the total dose and the dose per fraction.</p>
          <h2>The Linear-Quadratic Model</h2>
          <p>The surviving fraction (S) after a single dose d is modeled by a linear and a quadratic component of cell killing. The α/β ratio is the dose at which the two components contribute equally.</p>
          <MathJax.Provider>
            <div className="text-center mb-3"><MathJax.Node formula={'S=e^{-(\\alpha d+\\beta d^2)}'} /></div>
            <div className="text-center mb-3"><MathJax.Node formula={'BED=nd\\left(1+\\frac{d}{\\alpha/\\beta}\\right)'} /></div>
            <div className="text-center mb-3"><MathJax.Node formula={'EQD_2=\\frac{BED}{1+2/(\\alpha/\\beta)}'} /></div>
          </MathJax.Provider>
          <dl>
            <dt>n</dt><dd>Number of fractions.</dd>
            <dt>d</dt><dd>Dose per fraction (Gy).</dd>
            <dt>α/β</dt><dd>Fraction size sensitivity (Gy), not intrinsic radiosensitivity.</dd>
            <dt>BED</dt><dd>Biologically effective dose for a specified α/β.</dd>
            <dt>EQD<sub>2</sub></dt><dd>Equivalent total dose delivered in 2 Gy fractions.</dd>
          </dl>
          <h2>The Bigger Picture</h2>
          <p>Many late-responding normal tissues have an α/β ratio of about 2–3 Gy, while oral mucosa and most head and neck squamous cell carcinomas are commonly modeled near 10 Gy. Smaller fractions preferentially spare low α/β tissues, which can improve the therapeutic ratio. These values are illustrative and vary with the tissue and endpoint.</p>
          <h3>Take it Further</h3>
          <ul>
            <li>At a fixed total dose, what happens to late-tissue BED when fraction size increases?</li>
            <li>Compare conventional and hyperfractionated presets. Why can tumor BED rise while late-tissue BED falls?</li>
            <li>What happens if the tumor itself has a low α/β ratio?</li>
          </ul>
        </Col>
        <Col xs={12} md={6}>
          <p>Adjust the dose, fraction count and tissue α/β ratios to explore fractionation. Each tissue is compared with its own 2 Gy reference at the same physical dose.</p>
          <Form onSubmit={e => e.preventDefault()}>
            <Form.Group controlId="fractionation-preset">
              <Form.Label><strong>Presets</strong></Form.Label>
              <Form.Control as="select" custom value={presetIndex < 0 ? '' : String(presetIndex)} onChange={selectPreset}>
                <option value="">Custom</option>
                {PRESETS.map((p, i) => <option key={p.label} value={String(i)}>{p.label}</option>)}
              </Form.Control>
            </Form.Group>
            <div key={resetKey}>
              <DoseRange id="fractionation-total" label="Total dose (Gy)" value={state.total} min={20} max={90} step={0.1} onChange={v => update('total', v)} />
              <DoseRange id="fractionation-count" label="Number of fractions" value={state.fractions} min={5} max={80} step={1} onChange={v => update('fractions', v)} />
              <DoseRange id="fractionation-tumor" label="Tumor α/β (Gy)" value={state.tumorAB} min={1} max={20} step={0.5} variant="primary" onChange={v => update('tumorAB', v)} />
              <DoseRange id="fractionation-normal" label="Normal tissue α/β (Gy)" value={state.normalAB} min={1} max={20} step={0.5} variant="danger" onChange={v => update('normalAB', v)} />
            </div>
            <Form.Group controlId="fractionation-dose-per-fraction">
              <Form.Label><strong>Dose per fraction (Gy)</strong></Form.Label>
              <Form.Control readOnly value={dose.toFixed(2)} />
            </Form.Group>
          </Form>
          {dose > 8 && <Alert variant="warning">At large fraction sizes the LQ model is less certain. This is not a clinical dose recommendation.</Alert>}
          <TissueResult name="Tumor" ab={state.tumorAB} total={state.total} fractions={state.fractions} variant="primary" />
          <TissueResult name="Normal Tissue" ab={state.normalAB} total={state.total} fractions={state.fractions} variant="danger" />
          <Button variant="dark" type="button" onClick={() => { setState(DEFAULTS); setResetKey(k => k + 1); }}>Reset</Button>
          <p className="text-muted mt-3"><small>Educational model only, not a treatment-planning tool. Assumes complete interfraction repair and uniform local dose. Does not model repopulation, treatment time, oxygenation, or dose-volume effects. BED values for different α/β ratios are not directly comparable measures of toxicity.</small></p>
        </Col>
      </Row>
      <hr />
      <small>Husain ZA, St John M. Radiotherapy principles in head and neck cancer: radiation physics, radiobiology, and clinical principles. In: <em>Cummings Otolaryngology: Head and Neck Surgery</em>. 8th ed. Elsevier; 2026:1112–1132.e4.</small>
    </div>
  );
}
