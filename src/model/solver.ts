import { ASSETS, CONDUITS, SCENARIOS } from "./topology";
import type {
  AssetNode,
  AttackPath,
  ConduitEdge,
  ConduitStatus,
  ControlId,
  ScenarioId,
  SimulationResult,
  ZoneId,
} from "./types";

const ASSET_BY_ID = new Map<string, AssetNode>(ASSETS.map((a) => [a.id, a]));
const SCENARIO_BY_ID = new Map(SCENARIOS.map((s) => [s.id, s]));

const CRITICALITY_WEIGHT: Record<AssetNode["criticality"], number> = {
  critical: 3.0,
  high: 2.0,
  medium: 1.0,
};

const MAX_DEPTH = 10;
const MAX_PATHS = 250;

function isConduitBlocked(edge: ConduitEdge, enabled: Set<ControlId>): ControlId[] {
  return edge.mitigatedBy.filter((ctrl) => enabled.has(ctrl));
}

function enumerateSimplePaths(
  entryNodeId: string,
  activeEdges: ConduitEdge[]
): AttackPath[] {
  const adjacency = new Map<string, { to: string; edgeId: string }[]>();
  for (const edge of activeEdges) {
    const list = adjacency.get(edge.from) ?? [];
    list.push({ to: edge.to, edgeId: edge.id });
    adjacency.set(edge.from, list);
    if (edge.bidirectional) {
      const rev = adjacency.get(edge.to) ?? [];
      rev.push({ to: edge.from, edgeId: edge.id });
      adjacency.set(edge.to, rev);
    }
  }

  const results: AttackPath[] = [];

  function dfs(current: string, visited: Set<string>, nodes: string[], edgeIds: string[]) {
    if (results.length >= MAX_PATHS) return;
    if (nodes.length > 1) {
      const target = ASSET_BY_ID.get(current);
      results.push({
        nodes: [...nodes],
        edgeIds: [...edgeIds],
        targetNodeId: current,
        reachesCrownJewel: Boolean(target?.isCrownJewel),
      });
    }
    if (nodes.length >= MAX_DEPTH) return;

    const neighbors = adjacency.get(current) ?? [];
    for (const next of neighbors) {
      if (visited.has(next.to)) continue;
      visited.add(next.to);
      nodes.push(next.to);
      edgeIds.push(next.edgeId);
      dfs(next.to, visited, nodes, edgeIds);
      edgeIds.pop();
      nodes.pop();
      visited.delete(next.to);
    }
  }

  dfs(entryNodeId, new Set([entryNodeId]), [entryNodeId], []);
  return results;
}

function computeReachable(entryNodeId: string, paths: AttackPath[]): string[] {
  const set = new Set<string>([entryNodeId]);
  for (const p of paths) {
    for (const n of p.nodes) set.add(n);
  }
  return Array.from(set);
}

function computeViolatedZones(reachableNodeIds: string[]): ZoneId[] {
  const zones = new Set<ZoneId>();
  for (const id of reachableNodeIds) {
    const asset = ASSET_BY_ID.get(id);
    if (asset) zones.add(asset.zone);
  }
  return Array.from(zones);
}

function computeShortestPaths(paths: AttackPath[]): Record<string, AttackPath> {
  const map: Record<string, AttackPath> = {};
  for (const path of paths) {
    const existing = map[path.targetNodeId];
    if (!existing || path.nodes.length < existing.nodes.length) {
      map[path.targetNodeId] = path;
    }
  }
  return map;
}

function computeRiskScore(
  reachableNodeIds: string[],
  violatedZones: ZoneId[],
  activeTraversedConduits: Set<string>,
  hasBreachSla: boolean
): { score: number; dwellReduction: number } {
  const totalWeight = ASSETS.reduce((acc, a) => acc + CRITICALITY_WEIGHT[a.criticality], 0);
  const reachedWeight = reachableNodeIds.reduce((acc, id) => {
    const a = ASSET_BY_ID.get(id);
    return acc + (a ? CRITICALITY_WEIGHT[a.criticality] : 0);
  }, 0);

  const totalCrownJewels = ASSETS.filter((a) => a.isCrownJewel).length;
  const reachedCrownJewels = reachableNodeIds.filter(
    (id) => ASSET_BY_ID.get(id)?.isCrownJewel
  ).length;

  // Component 1: Weighted blast radius (0-38 pts)
  const blastPts = (reachedWeight / totalWeight) * 38;

  // Component 2: Crown-jewel exposure (0-34 pts)
  const crownPts = (reachedCrownJewels / totalCrownJewels) * 34;

  // Component 3: Zone-boundary & conduit violations (0-18 pts)
  const extraZones = Math.max(0, violatedZones.length - 1);
  const zonePts = Math.min(10, extraZones * 2.5);
  const conduitPts = Math.min(8, activeTraversedConduits.size * 1.1);

  // Component 4: Dwell-time & supplier containment exposure (0-10 pts)
  // Always at least 4 pts baseline dwell exposure, up to 10 pts when lateral paths survive.
  const baseDwell = activeTraversedConduits.size > 0 ? 10 : 5;
  const dwellReduction = hasBreachSla ? (activeTraversedConduits.size > 0 ? 7 : 3) : 0;
  const dwellPts = Math.max(0, baseDwell - dwellReduction);

  const raw = Math.round(blastPts + crownPts + zonePts + conduitPts + dwellPts);
  return {
    score: Math.max(0, Math.min(100, raw)),
    dwellReduction,
  };
}

function classifySeverity(score: number): SimulationResult["severity"] {
  if (score >= 75) return "Critical";
  if (score >= 50) return "High";
  if (score >= 25) return "Moderate";
  return "Low";
}

export function simulateBreach(
  scenarioId: ScenarioId,
  enabledControlsInput: Iterable<ControlId>
): SimulationResult {
  const scenario = SCENARIO_BY_ID.get(scenarioId);
  if (!scenario) {
    throw new Error(`Unknown scenario: ${scenarioId}`);
  }

  const enabledSet = new Set<ControlId>(enabledControlsInput);
  const enabledControls = Array.from(enabledSet);

  // Baseline (0 controls)
  const baselinePaths = enumerateSimplePaths(scenario.entryNodeId, CONDUITS);
  const baselineReachableNodeIds = computeReachable(scenario.entryNodeId, baselinePaths);
  const baselineViolatedZones = computeViolatedZones(baselineReachableNodeIds);
  const baselineTraversedEdges = new Set<string>();
  for (const p of baselinePaths) {
    for (const eid of p.edgeIds) baselineTraversedEdges.add(eid);
  }
  const baselineCrownJewelsExposed = baselineReachableNodeIds.filter(
    (id) => ASSET_BY_ID.get(id)?.isCrownJewel
  );
  const baselineRisk = computeRiskScore(
    baselineReachableNodeIds,
    baselineViolatedZones,
    baselineTraversedEdges,
    false
  );

  // Active (with enabled controls)
  const activeEdges = CONDUITS.filter((e) => isConduitBlocked(e, enabledSet).length === 0);
  const survivingPaths = enumerateSimplePaths(scenario.entryNodeId, activeEdges);
  const reachableNodeIds = computeReachable(scenario.entryNodeId, survivingPaths);
  const violatedZones = computeViolatedZones(reachableNodeIds);
  const activeTraversedEdges = new Set<string>();
  for (const p of survivingPaths) {
    for (const eid of p.edgeIds) activeTraversedEdges.add(eid);
  }
  const crownJewelsExposed = reachableNodeIds.filter(
    (id) => ASSET_BY_ID.get(id)?.isCrownJewel
  );

  const survivingPathKeys = new Set(survivingPaths.map((p) => p.edgeIds.join(">")));
  const blockedPaths = baselinePaths.filter(
    (p) => !survivingPathKeys.has(p.edgeIds.join(">"))
  );

  const reachableSet = new Set(reachableNodeIds);
  const protectedNodeIds = baselineReachableNodeIds.filter((id) => !reachableSet.has(id));

  const conduitStatuses: ConduitStatus[] = CONDUITS.map((edge) => {
    const blockingControls = isConduitBlocked(edge, enabledSet);
    const isBlocked = blockingControls.length > 0;
    const isTraversedInBaseline = baselineTraversedEdges.has(edge.id);
    const isTraversedActive = activeTraversedEdges.has(edge.id);
    return {
      edge,
      isBlocked,
      blockingControls,
      isTraversedInBaseline,
      isTraversedActive,
      isMitigatedOnScenarioPath: isTraversedInBaseline && !isTraversedActive && isBlocked,
    };
  });

  const activeRisk = computeRiskScore(
    reachableNodeIds,
    violatedZones,
    activeTraversedEdges,
    enabledSet.has("breach-sla-24h")
  );

  const blastRadiusPct = Math.round((reachableNodeIds.length / ASSETS.length) * 100);
  const baselineBlastRadiusPct = Math.round(
    (baselineReachableNodeIds.length / ASSETS.length) * 100
  );

  return {
    scenario,
    enabledControls,
    reachableNodeIds,
    baselineReachableNodeIds,
    protectedNodeIds,
    crownJewelsExposed,
    baselineCrownJewelsExposed,
    survivingPaths,
    baselinePaths,
    blockedPaths,
    shortestPathsByTarget: computeShortestPaths(survivingPaths),
    violatedZones,
    baselineViolatedZones,
    conduitStatuses,
    activeViolatedConduitIds: Array.from(activeTraversedEdges),
    mitigatedConduitIds: conduitStatuses
      .filter((cs) => cs.isMitigatedOnScenarioPath)
      .map((cs) => cs.edge.id),
    blastRadiusPct,
    baselineBlastRadiusPct,
    riskScore: activeRisk.score,
    baselineRiskScore: baselineRisk.score,
    riskDelta: activeRisk.score - baselineRisk.score,
    dwellTimeReductionPoints: activeRisk.dwellReduction,
    severity: classifySeverity(activeRisk.score),
  };
}
