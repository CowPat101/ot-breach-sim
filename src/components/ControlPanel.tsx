import React from "react";
import { CONTROLS } from "../model/topology";
import type { ControlId, PresetId, SimulationResult } from "../model/types";

interface ControlPanelProps {
  enabledControls: Set<ControlId>;
  activePreset: PresetId;
  result: SimulationResult;
  onToggleControl: (id: ControlId) => void;
  onSelectPreset: (preset: "baseline" | "iec-62443-target") => void;
}

export const ControlPanel: React.FC<ControlPanelProps> = ({
  enabledControls,
  activePreset,
  result,
  onToggleControl,
  onSelectPreset,
}) => {
  return (
    <section className="card">
      <div className="card-header">
        <div>
          <h2 className="card-title">What-If Control Panel</h2>
          <p className="card-subtitle">Toggle technical &amp; contractual controls to recalculate blast radius live</p>
        </div>
        <div className="preset-row">
          <button
            type="button"
            className={`preset-btn ${activePreset === "baseline" ? "active" : ""}`}
            onClick={() => onSelectPreset("baseline")}
          >
            Baseline
          </button>
          <button
            type="button"
            className={`preset-btn ${activePreset === "iec-62443-target" ? "active" : ""}`}
            onClick={() => onSelectPreset("iec-62443-target")}
          >
            IEC 62443 Target
          </button>
          {activePreset === "custom" && (
            <span className="preset-btn active" aria-label="Custom control preset active">
              Custom
            </span>
          )}
        </div>
      </div>

      <div className="control-list">
        {CONTROLS.map((ctrl) => {
          const isOn = enabledControls.has(ctrl.id);
          const blockedCount = result.conduitStatuses.filter(
            (cs) => cs.isMitigatedOnScenarioPath && cs.blockingControls.includes(ctrl.id)
          ).length;

          return (
            <div
              key={ctrl.id}
              role="switch"
              aria-checked={isOn}
              tabIndex={0}
              className={`control-row ${isOn ? "enabled" : ""}`}
              onClick={() => onToggleControl(ctrl.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onToggleControl(ctrl.id);
                }
              }}
            >
              <div className="control-info">
                <div className="control-head">
                  <span className="control-name">{ctrl.name}</span>
                  <span className={`tag-pill ${ctrl.category === "governance" ? "gov" : ""}`}>
                    {ctrl.iecRef}
                  </span>
                  {isOn && blockedCount > 0 && (
                    <span className="tag-pill active-block">
                      Blocks {blockedCount} conduit{blockedCount > 1 ? "s" : ""}
                    </span>
                  )}
                  {isOn && ctrl.id === "breach-sla-24h" && result.dwellTimeReductionPoints > 0 && (
                    <span className="tag-pill active-block">
                      -{result.dwellTimeReductionPoints} dwell risk
                    </span>
                  )}
                </div>
                <div className="control-desc">{ctrl.impactSummary}</div>
              </div>
              <div className={`switch ${isOn ? "on" : ""}`} aria-hidden="true" />
            </div>
          );
        })}
      </div>
    </section>
  );
};
