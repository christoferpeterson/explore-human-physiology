import React from 'react';
import {
	Switch,
	Route,
	Link
} from "react-router-dom";
import {Container,Nav,Navbar,NavDropdown,NavLink} from "react-bootstrap";

import { CodeSquare } from 'react-bootstrap-icons';

import HomePage from './HomePage';
import EquilibriumPotentialPage from './PotentialPages/EquilibriumPotentialPage';
import RestingMembranePotentialPage from './PotentialPages/RestingMembranePotentialPage';
import ActionPotentialPage from './PotentialPages/ActionPotentialPage';
import SarcomerePage from './FunctionalUnitPages/SarcomerePage';
import RadiationFractionationPage from './RadiobiologyPages/RadiationFractionationPage';
import OxygenEnhancementRatioPage from './RadiobiologyPages/OxygenEnhancementRatioPage';
import ClonogenicCellSurvivalPage from './RadiobiologyPages/ClonogenicCellSurvivalPage';
import RadiationDoseFalloffPage from './RadiobiologyPages/RadiationDoseFallOffPage';
import TumorRepopulationPage from './RadiobiologyPages/TumorRepopulationPage';
import LinearEnergyTransferPage from './RadiobiologyPages/LinearEnergyTransferPage';
import RadiationMeasurementPage from './RadiobiologyPages/RadiationMeasurementPage';

function App() {
	return (
		<div>
			<Navbar style={{marginBottom:20}} bg="light" expand="lg">
				<Container>
					<Navbar.Brand href="#">Explore Human Physiology</Navbar.Brand>
					<Navbar.Toggle aria-controls="basic-navbar-nav" />
					<Navbar.Collapse id="basic-navbar-nav">
						<Nav className="mr-auto">
							<NavDropdown title="Cell Membrane" id="basic-nav-dropdown">
								<NavDropdown.Item><Link to="equilibrium-potential">Equilibrium Potential</Link></NavDropdown.Item>
								<NavDropdown.Item><Link to="resting-membrane-potential">Resting Membrane Potential</Link></NavDropdown.Item>
								<NavDropdown.Item><Link to="action-potential">Action Potential</Link></NavDropdown.Item>
							</NavDropdown>
							<NavDropdown title="Functional Units" id="basic-nav-dropdown">
								<NavDropdown.Item><Link to="sarcomere">Sarcomere</Link></NavDropdown.Item>
							</NavDropdown>
							<NavDropdown title="Radiobiology" id="radiobiology-nav-dropdown">
								<NavDropdown.Item as={Link} to="/radiobiology-radiation-measurement">
									Radiation Measurement
								</NavDropdown.Item>
								<NavDropdown.Item as={Link} to="/radiobiology-oxygen-enhancement-ratio">
									Oxygen Enhancement Ratio
								</NavDropdown.Item>
								<NavDropdown.Item as={Link} to="/radiobiology-fractionation">
									Fractionation
								</NavDropdown.Item>
								<NavDropdown.Item as={Link} to="/radiobiology-clonogenic-cell-survival">
									Clonogenic Cell Survival
								</NavDropdown.Item>
								<NavDropdown.Item as={Link} to="/radiobiology-radiation-dose-fall-off">
									Radiation Dose Fall-Off
								</NavDropdown.Item>
								<NavDropdown.Item as={Link} to="/radiobiology-tumor-repopulation">
									Tumor Repopulation
								</NavDropdown.Item>
								<NavDropdown.Item as={Link} to="/radiobiology-linear-energy-transfer">
									Linear Energy Transfer
								</NavDropdown.Item>
							</NavDropdown>
						</Nav>
						<NavLink style={{paddingLeft:0}} className="ml-auto" href="https://github.com/christoferpeterson/explore-human-physiology" target="_blank"  rel="noreferrer"><CodeSquare /> Contribute</NavLink>
						{/* <Form inline>
							<FormControl type="text" placeholder="Search" className="mr-sm-2" />
							<Button variant="outline-success">Search</Button>
						</Form> */}
					</Navbar.Collapse>
				</Container>
			</Navbar>
			<Container className="App">
				{/* A <Switch> looks through its children <Route>s and
				renders the first one that matches the current URL. */}
				<Switch>
					<Route exact path="/">
						<HomePage />
					</Route>
					<Route path="/equilibrium-potential">
						<EquilibriumPotentialPage />
					</Route>
					<Route path="/resting-membrane-potential">
						<RestingMembranePotentialPage />
					</Route>
					<Route path="/radiobiology-linear-energy-transfer">
						<LinearEnergyTransferPage />
					</Route>
					<Route path="/action-potential">
						<ActionPotentialPage />
					</Route>
					<Route path="/sarcomere">
						<SarcomerePage />
					</Route>
					<Route path="/radiobiology-fractionation">
						<RadiationFractionationPage />
					</Route>
					<Route path="/radiobiology-oxygen-enhancement-ratio">
						<OxygenEnhancementRatioPage />
					</Route>
					<Route path="/radiobiology-clonogenic-cell-survival">
						<ClonogenicCellSurvivalPage />
					</Route>
					<Route path="/radiobiology-radiation-dose-fall-off">
						<RadiationDoseFalloffPage />
					</Route>
					<Route path="/radiobiology-tumor-repopulation">
						<TumorRepopulationPage />
					</Route>
					<Route path="/radiobiology-linear-energy-transfer">
						<LinearEnergyTransferPage />
					</Route>
					<Route path="/radiobiology-radiation-measurement">
						<RadiationMeasurementPage />
					</Route>
          <Route component={() => (<div>404 Not found </div>)} />
				</Switch>
			</Container>
		</div>
	);
}

export default App;