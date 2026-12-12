import React from "react";
import {
	Link
} from "react-router-dom";

const HomePage = () => {
  return (
    <div>
      <h1>Explore Human Physiology</h1>
      <h2>Cell Membrane</h2>
      <ul>
        <li><Link to="equilibrium-potential">Equilibrium Potential</Link></li>
        <li><Link to="resting-membrane-potential">Resting Membrane Potential</Link></li>
        <li><Link to="action-potential">Action Potential</Link></li>
      </ul>
      <h2>Functional Units</h2>
      <ul>
        <li><Link to="sarcomere">Sarcomere</Link></li>
      </ul>
      <h2>Radiobiology</h2>
      <ul>
        <li><Link to="radiobiology-radiation-measurement">Radiation Measurement</Link></li>
        <li><Link to="radiobiology-oxygen-enhancement-ratio">Oxygen Enhancement Ratio</Link></li>
        <li><Link to="radiobiology-fractionation">Fractionation</Link></li>
        <li><Link to="radiobiology-clonogenic-cell-survival">Clonogenic Cell Survival</Link></li>
        <li><Link to="radiobiology-tumor-repopulation">Tumor Repopulation</Link></li>
      </ul>
    </div>
  )
}

export default HomePage;