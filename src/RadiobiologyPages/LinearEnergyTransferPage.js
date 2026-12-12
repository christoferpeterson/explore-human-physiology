import React, { useState } from 'react';
import { Alert, Button, Col, Form, InputGroup, Row, Table } from 'react-bootstrap';
import RangeSlider from 'react-bootstrap-range-slider';
import 'react-bootstrap-range-slider/dist/react-bootstrap-range-slider.css';
import MathJax from 'react-mathjax';

// Educational curves, not fitted clinical or experimental data.
export const DEFAULTS = { letValue: 0.3, oxygen: 40, dose: 2, peakLET: 100, peakRBE: 3, lowOER: 3 };
export const PRESETS = [
  { id: 'photon', label: 'Conventional photons', description: 'Sparse ionization from secondary electrons; substantial oxygen dependence. A well-oxygenated example.', settings: { ...DEFAULTS } },
  { id: 'protonEntrance', label: 'Proton entrance region', description: 'Relatively low LET in an illustrative proton entrance region. The modeled RBE is not the clinical proton RBE convention.', settings: { ...DEFAULTS, letValue: 2, oxygen: 20, dose: 1.8 } },
  { id: 'protonDistal', label: 'Proton distal region', description: 'Slowing protons may have higher LET near the distal range; a hypoxic example. Actual LET depends on energy and beam geometry.', settings: { ...DEFAULTS, letValue: 10, oxygen: 3, dose: 1.8 } },
  { id: 'carbon', label: 'Carbon-ion irradiation', description: 'Illustrative higher-LET carbon-ion region in hypoxic tissue. Neither LET nor RBE is constant throughout a clinical carbon field.', settings: { ...DEFAULTS, letValue: 80, oxygen: 3, dose: 2 } },
  { id: 'alpha', label: 'Alpha-particle irradiation', description: 'Dense energy deposition along an alpha track, as can occur in targeted alpha therapy. The selected dose is only illustrative, not a radionuclide prescription.', settings: { ...DEFAULTS, letValue: 100, oxygen: 5, dose: 0.5 } },
  { id: 'overkill', label: 'Very high LET / overkill', description: 'A hypothetical very densely ionizing track beyond the RBE peak. More energy per track need not mean more cell killing per unit absorbed dose.', settings: { ...DEFAULTS, letValue: 500, oxygen: 0, dose: 1 } }
];
export function matchingPreset(state) {
  return PRESETS.find(p => Object.keys(DEFAULTS).every(k => p.settings[k] === state[k]));
}
function valid(v, min, max, label) {
  if (!Number.isFinite(v) || v < min || v > max) throw new RangeError(`Invalid ${label}.`);
}
export function maximumOER(letValue, lowOER = 3) {
  valid(letValue, 0, 1000, 'LET'); valid(lowOER, 1, 3.5, 'low-LET OER');
  return 1 + (lowOER - 1) / (1 + (letValue / 50) ** 2);
}
export function modeledRBE(letValue, peakLET = 100, peakRBE = 3) {
  valid(letValue, 0, 1000, 'LET'); valid(peakLET, 50, 200, 'peak LET'); valid(peakRBE, 1, 5, 'peak RBE');
  const x = Math.max(0, letValue - 0.3) / (peakLET - 0.3);
  return 1 + (peakRBE - 1) * 2 * x / (1 + x * x);
}
export function calculateLETEffect(state) {
  const { letValue, oxygen, dose, peakLET, peakRBE, lowOER } = state;
  valid(letValue, 0.1, 1000, 'LET'); valid(oxygen, 0, 60, 'oxygen'); valid(dose, 0, 10, 'dose');
  const oerMax = maximumOER(letValue, lowOER);
  const rbe = modeledRBE(letValue, peakLET, peakRBE);
  const oerAtOxygen = 1 + (oerMax - 1) * oxygen / (oxygen + 3);
  const relative = oerAtOxygen / oerMax;
  return { oerMax, rbe, oerAtOxygen, relative,
    oxygenatedEquivalent: dose * relative,
    photonReferenceDose: dose * rbe,
    anoxicMatchingDose: dose * oerMax };
}

function NumericRange({ id, label, value, onChange, min, max, step, logarithmic = false }) {
  const [draft, setDraft] = useState(null);
  const commit = raw => {
    if (String(raw).trim() === '' || !Number.isFinite(Number(raw))) return;
    const v = Number(raw);
    const rounded = logarithmic ? v : min + Math.round((v - min) / step) * step;
    onChange(Number(Math.max(min, Math.min(max, rounded)).toFixed(4)));
  };
  const shift = sign => { setDraft(null); commit(logarithmic ? value * 10 ** (sign * 0.1) : value + sign * step); };
  return <Form.Group controlId={id}>
    <Form.Label><strong>{label}</strong></Form.Label>
    <Row className="align-items-center">
      <Col xs={12} sm={5}>
        <InputGroup size="sm">
          <InputGroup.Prepend><Button type="button" variant="dark" aria-label={`Decrease ${label}`} disabled={value <= min} onClick={() => shift(-1)}>−</Button></InputGroup.Prepend>
          <Form.Control type="number" min={min} max={max} step={logarithmic ? 'any' : step} value={draft === null ? value : draft}
            onChange={e => setDraft(e.target.value)} onBlur={() => { if (draft !== null) commit(draft); setDraft(null); }}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }} />
          <InputGroup.Append><Button type="button" variant="dark" aria-label={`Increase ${label}`} disabled={value >= max} onClick={() => shift(1)}>+</Button></InputGroup.Append>
        </InputGroup>
      </Col>
      <Col xs={12} sm={7} className="mt-2 mt-sm-0">
        <RangeSlider id={`${id}-slider`} aria-label={label} variant="primary" value={logarithmic ? Math.log10(value) : value}
          min={logarithmic ? -1 : min} max={logarithmic ? 3 : max} step={logarithmic ? 0.01 : step} tooltip="off"
          onChange={e => { setDraft(null); commit(logarithmic ? 10 ** Number(e.target.value) : e.target.value); }} />
        <div className="d-flex justify-content-between text-muted small"><span>{min}</span><span>{logarithmic ? 'Log scale' : ''}</span><span>{max}</span></div>
      </Col>
    </Row>
  </Form.Group>;
}

function TrackDiagram({ letValue }) {
  // Symbolic density, logarithmically compressed so tracks remain legible.
  const density = Math.round(8 + 100 * (Math.log10(letValue) + 1) / 4);
  const track = (y, count, color) => <g>
    <line x1="26" x2="494" y1={y} y2={y} stroke={color} opacity="0.55" />
    {Array.from({ length: count }, (_, i) => {
      const x = 32 + 454 * (i + 0.5) / count;
      const dy = Math.sin(i * 2.39996) * (4 + (i % 4) * 3);
      return <circle key={i} cx={x} cy={y + dy} r="3.2" fill={color} opacity="0.85" />;
    })}
  </g>;
  return <div className="border rounded p-2 mb-3">
    <h5 className="text-center">Energy Deposition Along a Track</h5>
    <svg viewBox="0 0 520 151" width="100%" role="img" aria-label={`Symbolic comparison of a low LET track with the selected ${letValue.toFixed(2)} keV per micrometer track.`}>
      <rect x="10" y="5" width="500" height="65" rx="5" fill="#007bff" opacity="0.07" />
      <text x="22" y="23" fill="#0056b3" fontSize="13">Low-LET reference: 0.3 keV/μm</text>
      {track(48, 20, '#007bff')}
      <rect x="10" y="79" width="500" height="65" rx="5" fill="#dc3545" opacity="0.07" />
      <text x="22" y="97" fill="#a71d2a" fontSize="13">Selected LET: {Number(letValue.toPrecision(3))} keV/μm</text>
      {track(122, density, '#dc3545')}
    </svg>
    <p className="small text-muted mb-0">Equal schematic track lengths, not equal absorbed doses. Dots are symbolic; their number and spacing are not measured ionization yields, particle ranges or DNA lesion counts.</p>
  </div>;
}

function LETGraph({ state, result }) {
  const left = 54, right = 515, top = 29, bottom = 251;
  const x = l => left + (Math.log10(l) + 1) / 4 * (right - left);
  const y = v => bottom - (v - 1) / 4 * (bottom - top);
  const path = fn => Array.from({ length: 241 }, (_, i) => {
    const l = 10 ** (-1 + 4 * i / 240);
    return `${i ? 'L' : 'M'}${x(l).toFixed(2)} ${y(fn(l)).toFixed(2)}`;
  }).join(' ');
  return <div className="border rounded p-2 mb-3">
    <h5 className="text-center">OER and RBE vs. LET</h5>
    <svg viewBox="0 0 540 303" width="100%" role="img" aria-label={`Schematic OER and RBE curves. Selected LET ${state.letValue.toFixed(2)}, maximum OER ${result.oerMax.toFixed(2)}, modeled RBE ${result.rbe.toFixed(2)}.`}>
      <rect x={x(state.peakLET)} y={top} width={right - x(state.peakLET)} height={bottom - top} fill="#ffc107" opacity="0.12" />
      {[1,2,3,4,5].map(v => <g key={v}><line x1={left} x2={right} y1={y(v)} y2={y(v)} stroke="#adb5bd" strokeDasharray="3 4"/><text x={left-9} y={y(v)+4} fontSize="12" textAnchor="end" fill="#495057">{v}</text></g>)}
      {[0.1,1,10,100,1000].map(v => <g key={v}><line x1={x(v)} x2={x(v)} y1={top} y2={bottom} stroke="#dee2e6"/><text x={x(v)} y={bottom+18} fontSize="12" textAnchor="middle" fill="#495057">{v}</text></g>)}
      <path d={`M${left} ${top} V${bottom} H${right}`} stroke="#495057" fill="none" />
      <path d={path(l => maximumOER(l, state.lowOER))} stroke="#007bff" strokeWidth="3" fill="none" />
      <path d={path(l => modeledRBE(l, state.peakLET, state.peakRBE))} stroke="#dc3545" strokeWidth="3" strokeDasharray="7 3" fill="none" />
      <line x1={x(state.letValue)} x2={x(state.letValue)} y1={top} y2={bottom} stroke="#343a40" strokeDasharray="4 4" />
      <circle cx={x(state.letValue)} cy={y(result.oerMax)} r="5" fill="#007bff" stroke="white" />
      <rect x={x(state.letValue)-4} y={y(result.rbe)-4} width="8" height="8" fill="#dc3545" stroke="white" />
      <text x={(x(state.peakLET)+right)/2} y="19" textAnchor="middle" fontSize="11" fill="#856404">Beyond RBE peak</text>
      <text x={(left+right)/2} y="292" textAnchor="middle" fontSize="13" fill="#343a40">LET (keV/μm, logarithmic scale)</text>
      <text transform="translate(15 140) rotate(-90)" textAnchor="middle" fontSize="12" fill="#343a40">Dose ratio (dimensionless)</text>
    </svg>
    <div className="small d-flex flex-wrap justify-content-center"><span className="text-primary mr-3">━ Maximum OER</span><span className="text-danger mr-3">┄ Modeled RBE</span><span className="text-muted">│ Selected LET</span></div>
    <p className="small text-muted mb-0 mt-2">Independent illustrative curves, not fitted experimental measurements. Shading marks LET above the selected RBE peak (overkill region in this model).</p>
  </div>;
}

export default function LinearEnergyTransferPage() {
  const [state, setState] = useState({ ...DEFAULTS });
  const [revision, setRevision] = useState(0);
  const [advanced, setAdvanced] = useState(false);
  const update = (field, value) => setState(previous => ({ ...previous, [field]: value }));
  const apply = settings => { setState({ ...settings }); setRevision(k => k + 1); };
  const preset = matchingPreset(state);
  const result = calculateLETEffect(state);
  const control = (key, label, min, max, step, logarithmic = false) => <NumericRange key={key} id={`let-${key}`} label={label} value={state[key]} min={min} max={max} step={step} logarithmic={logarithmic} onChange={v => update(key,v)} />;
  return <MathJax.Provider><div>
    <Row>
      <Col xs={12} md={6}>
        <h1>Linear Energy Transfer</h1>
        <p>Linear energy transfer (LET) describes the energy transferred locally per unit path length by a charged particle, commonly expressed in keV/μm. For photons, secondary charged particles produce the tracks that deposit energy.</p>
        <div className="text-center mb-3"><MathJax.Node formula={'LET=\\frac{dE_{\\mathrm{local}}}{dx}'} /></div>
        <h2>Track Structure and DNA Damage</h2>
        <p>Low-LET radiation produces relatively dispersed ionizations. Higher-LET tracks create denser clusters of damage that are more difficult to repair. LET is an average quantity; ions with the same LET can have different track structures and biological effects.</p>
        <h2>Oxygen Enhancement Ratio (OER)</h2>
        <p>Maximum OER compares the dose required in anoxia with that required under maximally oxygenated conditions for the same biological endpoint. For conventional photons it is often about 2.5–3. Higher LET generally reduces oxygen dependence as complex DNA damage becomes less amenable to chemical restitution and repair.</p>
        <div className="text-center mb-3"><MathJax.Node formula={'OER_{max}=\\frac{D_{anoxic}}{D_{oxygenated}}'} /></div>
        <h2>Relative Biological Effectiveness (RBE)</h2>
        <p>RBE compares the dose of a reference radiation with the dose of a test radiation needed to achieve the same biological endpoint, under otherwise matched conditions. RBE depends on dose, endpoint, radiation quality, tissue and oxygenation; it is not determined by LET alone.</p>
        <div className="text-center mb-3"><MathJax.Node formula={'RBE=\\frac{D_{reference}}{D_{test}}'} /></div>
        <h2>The Overkill Effect</h2>
        <p>As LET increases, RBE for cell killing generally rises to a maximum near 100–200 keV/μm and then falls. A very dense track can deposit more energy in a cell than is required for inactivation. At the same absorbed dose, fewer such tracks may be available to inactivate other cells. This is a reduction in efficiency per unit dose, not a claim that the individual track does less damage.</p>
        <h2>Clinical Relevance</h2>
        <Table striped bordered size="sm" responsive><thead><tr><th>Radiation</th><th>Teaching point</th></tr></thead><tbody>
          <tr><td>Photons</td><td>Low LET; substantial oxygen dependence.</td></tr>
          <tr><td>Protons</td><td>Generally low LET in the therapeutic region, increasing toward the end of range. Clinical practice commonly uses an RBE of 1.1, not this curve.</td></tr>
          <tr><td>Carbon ions</td><td>Higher LET in portions of the field; potentially reduced oxygen dependence. Clinical RBE uses specialized models.</td></tr>
          <tr><td>Alpha particles</td><td>Dense ionization and short ranges, important in targeted alpha therapy.</td></tr>
        </tbody></Table>
        <h3>Take it Further</h3>
        <ol><li>Compare the photon and carbon-ion presets at the same oxygen tension and dose. Which has a smaller modeled hypoxic penalty?</li><li>Move LET from 100 to 500 keV/μm with the default curve. Why does RBE fall even though OER approaches one?</li><li>Change only oxygen tension. Why does maximum OER stay fixed while the oxygenated-equivalent dose changes?</li><li>Move the RBE peak from 100 to 200 keV/μm. Why is LET alone insufficient to assign an RBE to a particular particle?</li></ol>
      </Col>
      <Col xs={12} md={6}>
        <h5>Radiation Scenario Presets</h5>
        <p className="small">Each preset replaces every parameter, including the optional curve settings. Values are illustrative and not prescriptions.</p>
        <div className="d-flex flex-wrap mb-2">{PRESETS.map(p => <Button key={p.id} type="button" size="sm" variant={preset && preset.id === p.id ? 'dark' : 'outline-secondary'} className="mr-1 mb-1" onClick={() => apply(p.settings)}>{p.label}</Button>)}</div>
        <Alert variant="secondary"><strong>{preset ? preset.label : 'Custom scenario'}</strong><div className="small">{preset ? preset.description : 'Explore how independent changes in LET, oxygenation, dose and curve shape influence the model.'}</div></Alert>
        <TrackDiagram letValue={state.letValue} />
        <LETGraph state={state} result={result} />
        <Form onSubmit={e => e.preventDefault()}>
          <div key={revision}>
            {control('letValue','Linear energy transfer (keV/μm)',0.1,1000,0.01,true)}
            {control('oxygen','Tissue oxygen tension (mmHg)',0,60,0.5)}
            {control('dose','Test absorbed dose (Gy)',0,10,0.1)}
            <Button type="button" variant="outline-secondary" size="sm" className="mb-3" aria-expanded={advanced} onClick={() => setAdvanced(v => !v)}>{advanced ? 'Hide' : 'Show'} illustrative curve settings</Button>
            {advanced && <div className="border rounded p-2 mb-3"><p className="small text-muted">These change schematic curve shapes, not actual beam characteristics.</p>{control('lowOER','Low-LET limiting OER',1,3.5,0.1)}{control('peakLET','LET at RBE peak (keV/μm)',50,200,5)}{control('peakRBE','Peak modeled RBE',1,5,0.1)}</div>}
          </div>
        </Form>
        <div className="border rounded p-3 mb-3" aria-live="polite">
          <Row className="mb-3"><Col><small>Maximum OER (anoxia / oxygenated)</small><h4 className="text-primary">{result.oerMax.toFixed(2)}</h4></Col><Col><small>Modeled RBE (oxygenated)</small><h4 className="text-danger">{result.rbe.toFixed(2)}</h4></Col></Row>
          <Row className="mb-3"><Col><small>Enhancement vs. anoxia at selected pO₂</small><h4>{result.oerAtOxygen.toFixed(2)}</h4></Col><Col><small>Relative dose effectiveness vs. full oxygenation</small><h4>{(100*result.relative).toFixed(1)}%</h4></Col></Row>
          <h5>Two independent equal-effect dose comparisons</h5>
          <Table size="sm" responsive><tbody>
            <tr><td>Selected test dose at selected pO₂</td><td className="text-right">{state.dose.toFixed(2)} Gy</td></tr>
            <tr><td>Same radiation, maximally oxygenated equivalent</td><td className="text-right">{result.oxygenatedEquivalent.toFixed(2)} Gy</td></tr>
            <tr><td>Photon reference equivalent if the test dose is delivered under maximal oxygenation</td><td className="text-right">{result.photonReferenceDose.toFixed(2)} Gy</td></tr>
            <tr><td>Anoxic test dose matching selected dose under maximal oxygenation</td><td className="text-right">{result.anoxicMatchingDose.toFixed(2)} Gy</td></tr>
          </tbody></Table>
          <p className="small mb-0">These are separate dose-ratio thought experiments, not BED, EQD₂, clinical RBE-weighted dose, radiation weighting factors, or predictions of survival. Do not use them for treatment planning.</p>
        </div>
        <Button type="button" variant="dark" onClick={() => { apply(DEFAULTS); setAdvanced(false); }}>Reset</Button>
        <h5 className="mt-4">About the model</h5>
        <p className="small">The OER curve is a decreasing rational function with an illustrative 50 keV/μm scale. The RBE curve is a separate peaked rational function with adjustable peak height and location, normalized to the illustrative photon reference at 0.3 keV/μm. Oxygen tension uses the saturation model from the OER page (half-maximal enhancement at 3 mmHg). All functions are schematic, dose-independent and not fitted to a cell line or clinical beam. RBE and OER are not inferred from each other.</p>
          <div className="text-center mb-3"><MathJax.Node formula={'OER_{max}(L)=1+\\frac{O_0-1}{1+(L/50)^2}'} /></div>
          <div className="text-center mb-3"><MathJax.Node formula={'RBE(L)=1+(R_{peak}-1)\\frac{2x}{1+x^2},\\quad x=\\frac{\\max(0,L-0.3)}{L_{peak}-0.3}'} /></div>
          <div className="text-center mb-3"><MathJax.Node formula={'OER(L,p)=1+[OER_{max}(L)-1]\\frac{p}{p+3}'} /></div>
      </Col>
    </Row>
    <hr/><h5>References</h5>
    <ol className="small pl-4">
      <li><a href="https://doi.org/10.1177/0146645314559144" target="_blank" rel="noopener noreferrer">ICRP Publication 127: Radiological Protection in Ion Beam Radiotherapy.</a></li>
      <li><a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC6200410/" target="_blank" rel="noopener noreferrer">Proton Relative Biological Effectiveness – Uncertainties and Opportunities.</a></li>
      <li><a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC3283483/" target="_blank" rel="noopener noreferrer">Theoretical analysis of the dose dependence of the oxygen enhancement ratio and its relevance for clinical applications.</a></li>
      <li><a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC10816679/" target="_blank" rel="noopener noreferrer">A Review of Numerical Models of Radiation Injury and Repair Considering Subcellular Targets and the Extracellular Microenvironment.</a></li>
    </ol>
  </div></MathJax.Provider>;
}
