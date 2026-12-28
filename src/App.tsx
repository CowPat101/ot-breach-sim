import React, { useMemo, useState } from "react";
import { ControlPanel } from "./components/ControlPanel";
import { ScenarioBreakdown } from "./components/ScenarioBreakdown";
import { TopologyMap } from "./components/TopologyMap";
import { simulateBreach } from "./model/solver";
import { ASSETS, PRESETS, SCENARIOS, ZONES } from "./model/topology";
import type { ControlId, PresetId, ScenarioId } from "./model/types";

const ASSET_MAP = new Map(ASSETS.map((a) => [a.id, a]));
const ZONE_MAP = new Map(ZONES.map((z) => [z.id, z]));

function getInitialState() {
  const params = new URLSearchParams(window.location.search);
  const rawScenario = params.get("scenario") as ScenarioId | null;
  const scenarioId: ScenarioId =
    rawScenario && SCENARIOS.some((s) => s.id === rawScenario)
      ? rawScenario
      : "oem-vpn-compromise";

  const rawPreset = params.get("preset");
  const initialControls: ControlId[] =
    rawPreset === "target" || rawPreset === "iec-62443-target"
      ? [...PRESETS["iec-62443-target"]]
      : rawPreset === "partial"
        ? ["jit-vendor-access", "jump-host-mfa", "breach-sla-24h"]
        : [];

  const theme: "dark" | "light" = params.get("theme") === "light" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", theme);
  return { scenarioId, initialControls, theme };
}

export const App: React.FC = () => {
  const init = useMemo(() => getInitialState(), []);
  const [scenarioId, setScenarioId] = useState<ScenarioId>(init.scenarioId);
  const [enabledControls, setEnabledControls] = useState<Set<ControlId>>(
    () => new Set(init.initialControls)
  );
  const [selectedNodeId, setSelectedNodeId] = useState<string>(
    () => SCENARIOS.find((s) => s.id === init.scenarioId)?.entryNodeId ?? "ctrl-scada"
  );
  const [theme, setTheme] = useState<"dark" | "light">(init.theme);

  React.useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  const result = useMemo(
    () => simulateBreach(scenarioId, enabledControls),
    [scenarioId, enabledControls]
  );

  const activePreset: PresetId = useMemo(() => {
    if (enabledControls.size === 0) return "baseline";
    if (
      enabledControls.size === PRESETS["iec-62443-target"].length &&
      PRESETS["iec-62443-target"].every((c) => enabledControls.has(c))
    ) {
      return "iec-62443-target";
    }
    return "custom";
  }, [enabledControls]);

  const handleToggleControl = (id: ControlId) => {
    setEnabledControls((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleEnableControl = (id: ControlId) => {
    setEnabledControls((prev) => new Set(prev).add(id));
  };

  const handleSelectPreset = (preset: "baseline" | "iec-62443-target") => {
    setEnabledControls(new Set(PRESETS[preset]));
  };

  const handleSelectScenario = (id: ScenarioId) => {
    setScenarioId(id);
    const sc = SCENARIOS.find((s) => s.id === id);
    if (sc) setSelectedNodeId(sc.entryNodeId);
  };

  const selectedNode = ASSET_MAP.get(selectedNodeId) ?? ASSETS[0];
  const selectedZone = ZONE_MAP.get(selectedNode.zone);
  const relatedConduits = result.conduitStatuses.filter(
    (cs) => cs.edge.from === selectedNode.id || cs.edge.to === selectedNode.id
  );

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">OT</div>
          <div>
            <h1>OT Breach Sim — Wind-Farm Assume-Breach Simulator</h1>
            <p>Synthetic 12-Turbine IEC 62443 / Purdue Zone &amp; Conduit Blast-Radius Explorer</p>
          </div>
        </div>

        <div className="topbar-metrics">
          <div className="metric-pill">
            <span className="label">Risk Score</span>
            <span className={`value severity-${result.severity}`}>
              {result.riskScore}/100 ({result.severity})
            </span>
            {result.riskDelta < 0 && (
              <span className="delta-good">{result.riskDelta}</span>
            )}
          </div>
          <div className="metric-pill">
            <span className="label">Blast Radius</span>
            <span className="value">{result.blastRadiusPct}%</span>
          </div>
          <button
            type="button"
            className="theme-btn"
            onClick={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
          >
            {theme === "dark" ? "☀ Light Mode" : "☾ Dark Mode"}
          </button>
        </div>
      </header>

      {/* Scenario Selector Strip */}
      <nav className="scenario-strip" aria-label="Assume-Breach Scenarios">
        {SCENARIOS.map((sc) => {
          const isActive = sc.id === scenarioId;
          const isMitigated = isActive && result.crownJewelsExposed.length === 0;
          return (
            <button
              key={sc.id}
              type="button"
              className={`scenario-btn ${isActive ? "active" : ""} ${isMitigated ? "mitigated" : ""}`}
              onClick={() => handleSelectScenario(sc.id)}
            >
              <span className="sc-tag">{ZONE_MAP.get(sc.entryZone)?.purdueLevel}</span>
              <span className="sc-title">{sc.shortName}</span>
            </button>
          );
        })}
      </nav>

      {/* Main 2-Column Workspace */}
      <main className="workspace-grid">
        <div>
          <section className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">IEC 62443 Zone &amp; Conduit Map</h2>
                <p className="card-subtitle">
                  Click any asset to inspect supplier dependencies, zone boundaries, and conduit status
                </p>
              </div>
              <div className="legend">
                <span className="legend-item">
                  <span className="dot dot-danger" /> Active Breach Path
                </span>
                <span className="legend-item">
                  <span className="dot dot-success" /> Blocked / Shielded
                </span>
                <span className="legend-item">
                  <span className="dot dot-warning" /> ★ Crown Jewel
                </span>
                <span className="legend-item">
                  <span className="dot dot-idle" /> Uninvolved Conduit
                </span>
              </div>
            </div>

            <TopologyMap
              result={result}
              selectedNodeId={selectedNodeId}
              onSelectNode={setSelectedNodeId}
            />
          </section>

          {/* Asset Node Inspector */}
          <section className="card inspector" aria-label="Selected Asset Inspector">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <div>
                <h2 className="card-title">Asset Inspector · {selectedNode.name}</h2>
                <p className="card-subtitle">{selectedNode.description}</p>
              </div>
              <span className="tag-pill">
                {selectedNode.isCrownJewel ? "★ OT CROWN JEWEL" : `${selectedNode.criticality.toUpperCase()} CRITICALITY`}
              </span>
            </div>

            <div className="inspector-grid">
              <div className="inspector-meta">
                <div className="k">IEC 62443 Zone</div>
                <div className="v">{selectedZone?.iecZone} ({selectedNode.purdueLevel})</div>
              </div>
              <div className="inspector-meta">
                <div className="k">Supplier Dependency</div>
                <div className="v">{selectedNode.supplierDependency}</div>
              </div>
              <div className="inspector-meta">
                <div className="k">Current Breach Status</div>
                <div className="v">
                  {result.reachableNodeIds.includes(selectedNode.id)
                    ? selectedNode.id === result.scenario.entryNodeId
                      ? "Breach Entry Point"
                      : "Reachable / Compromised"
                    : result.protectedNodeIds.includes(selectedNode.id)
                      ? "Shielded by Active Controls"
                      : "Not Impacted in Scenario"}
                </div>
              </div>
            </div>

            <div className="conduit-mini-list">
              {relatedConduits.map((cs) => {
                const dir = cs.edge.from === selectedNode.id ? "OUT" : "IN";
                const cls = cs.isTraversedActive
                  ? "chip chip-danger"
                  : cs.isBlocked
                    ? "chip chip-success"
                    : "chip";
                return (
                  <span key={cs.edge.id} className={cls}>
                    [{dir}] {cs.edge.iecConduit} · {cs.edge.label} ({cs.edge.protocol})
                    {cs.isBlocked ? " — BLOCKED" : ""}
                  </span>
                );
              })}
            </div>
          </section>
        </div>

        <div className="right-col">
          <ControlPanel
            enabledControls={enabledControls}
            activePreset={activePreset}
            result={result}
            onToggleControl={handleToggleControl}
            onSelectPreset={handleSelectPreset}
          />
          <ScenarioBreakdown
            result={result}
            enabledControls={enabledControls}
            onEnableControl={handleEnableControl}
          />
        </div>
      </main>

      <footer className="footer-note">
        100% synthetic reference wind-farm topology grounded in public IEC 62443, Purdue, NCSC CAF, and CISA ICS concepts.
      </footer>
    </div>
  );
};
