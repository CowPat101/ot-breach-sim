import React from "react";
import { ASSETS, CONTROLS } from "../model/topology";
import type { ControlId, SimulationResult } from "../model/types";

interface ScenarioBreakdownProps {
  result: SimulationResult;
  enabledControls: Set<ControlId>;
  onEnableControl: (id: ControlId) => void;
}

const CONTROL_MAP = new Map(CONTROLS.map((c) => [c.id, c]));
const TOTAL_CROWN_JEWELS = ASSETS.filter((a) => a.isCrownJewel).length;

export const ScenarioBreakdown: React.FC<ScenarioBreakdownProps> = ({
  result,
  enabledControls,
  onEnableControl,
}) => {
  const activeConduits = result.conduitStatuses.filter((c) => c.isTraversedActive);
  const mitigatedConduits = result.conduitStatuses.filter((c) => c.isMitigatedOnScenarioPath);

  return (
    <section className="card">
      <div className="card-header">
        <div>
          <h2 className="card-title">{result.scenario.name}</h2>
          <p className="card-subtitle">{result.scenario.threatActor}</p>
        </div>
        <span className={`tag-pill severity-${result.severity}`}>
          {result.severity.toUpperCase()} RISK
        </span>
      </div>

      <div className="breakdown-body">
        <p style={{ margin: 0, fontSize: "12.8px", color: "var(--text-muted)" }}>
          {result.scenario.summary}
        </p>

        <div className="kpi-grid">
          <div className="kpi-box">
            <div className="kpi-label">Risk Score</div>
            <div className={`kpi-val severity-${result.severity}`}>
              {result.riskScore}
              <span style={{ fontSize: "12px", fontWeight: 500, color: "var(--text-muted)" }}>/100</span>
            </div>
            <div className="kpi-sub">
              {result.riskDelta < 0 ? `${result.riskDelta} vs baseline` : "Baseline unhardened"}
            </div>
          </div>

          <div className="kpi-box">
            <div className="kpi-label">Blast Radius</div>
            <div className="kpi-val">{result.blastRadiusPct}%</div>
            <div className="kpi-sub">
              {result.reachableNodeIds.length}/{ASSETS.length} assets
            </div>
          </div>

          <div className="kpi-box">
            <div className="kpi-label">Crown Jewels</div>
            <div className={`kpi-val ${result.crownJewelsExposed.length > 0 ? "severity-Critical" : "severity-Low"}`}>
              {result.crownJewelsExposed.length}/{TOTAL_CROWN_JEWELS}
            </div>
            <div className="kpi-sub">
              {result.crownJewelsExposed.length === 0 ? "All protected" : "Exposed to pivot"}
            </div>
          </div>

          <div className="kpi-box">
            <div className="kpi-label">Attack Paths</div>
            <div className="kpi-val">{result.survivingPaths.length}</div>
            <div className="kpi-sub">
              {result.blockedPaths.length} blocked
            </div>
          </div>
        </div>

        <div>
          <h3 className="section-label">Operational &amp; Safety Impact</h3>
          <ul className="impact-list">
            {result.scenario.operationalImpact.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="section-label">
            IEC 62443 Conduits ({activeConduits.length} Active · {mitigatedConduits.length} Mitigated)
          </h3>
          <div className="chip-row">
            {activeConduits.map((c) => (
              <span key={c.edge.id} className="chip chip-danger">
                {c.edge.iecConduit}: {c.edge.label}
              </span>
            ))}
            {mitigatedConduits.map((c) => (
              <span key={c.edge.id} className="chip chip-success">
                ✓ {c.edge.iecConduit}: {c.edge.label}
              </span>
            ))}
            {activeConduits.length === 0 && mitigatedConduits.length === 0 && (
              <span className="chip chip-success">No lateral conduits traversed</span>
            )}
          </div>
        </div>

        <div>
          <h3 className="section-label">Recommended Technical Controls (Click to Apply)</h3>
          <div className="chip-row">
            {result.scenario.recommendedTechnical.map((cid) => {
              const ctrl = CONTROL_MAP.get(cid);
              if (!ctrl) return null;
              const isOn = enabledControls.has(cid);
              return (
                <button
                  key={cid}
                  type="button"
                  className={`chip ${isOn ? "chip-success" : "chip-action"}`}
                  onClick={() => onEnableControl(cid)}
                >
                  {isOn ? "✓ " : "+ "}
                  {ctrl.shortName}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <h3 className="section-label">Contractual &amp; Supply-Chain Governance</h3>
          <ul className="impact-list">
            {result.scenario.recommendedContractual.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
};
