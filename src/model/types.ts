export type ZoneId =
  | "enterprise-suppliers"
  | "dmz"
  | "control"
  | "field-ot"
  | "physical";

export type ControlId =
  | "jump-host-mfa"
  | "jit-vendor-access"
  | "data-diode"
  | "phys-ot-airgap"
  | "signed-firmware"
  | "turbine-nac"
  | "breach-sla-24h";

export type ScenarioId =
  | "oem-vpn-compromise"
  | "phys-contractor-cctv"
  | "tailgated-badge-panel"
  | "rogue-turbine-laptop"
  | "stolen-jumphost-creds"
  | "poisoned-firmware";

export type PresetId = "baseline" | "iec-62443-target" | "custom";

export interface ZoneMeta {
  id: ZoneId;
  name: string;
  purdueLevel: string;
  iecZone: string;
  description: string;
  bandY: number;
  bandHeight: number;
}

export interface AssetNode {
  id: string;
  name: string;
  shortName: string;
  zone: ZoneId;
  purdueLevel: string;
  category: "supplier" | "dmz" | "control" | "field" | "physical";
  supplierDependency: string;
  criticality: "critical" | "high" | "medium";
  isCrownJewel: boolean;
  description: string;
  x: number;
  y: number;
}

export interface ConduitEdge {
  id: string;
  from: string;
  to: string;
  label: string;
  protocol: string;
  iecConduit: string;
  mitigatedBy: ControlId[];
  bidirectional?: boolean;
  description: string;
}

export interface SecurityControl {
  id: ControlId;
  name: string;
  shortName: string;
  category: "technical" | "governance";
  iecRef: string;
  description: string;
  impactSummary: string;
}

export interface BreachScenario {
  id: ScenarioId;
  name: string;
  shortName: string;
  entryNodeId: string;
  entryZone: ZoneId;
  summary: string;
  threatActor: string;
  operationalImpact: string[];
  recommendedTechnical: ControlId[];
  recommendedContractual: string[];
}

export interface AttackPath {
  nodes: string[];
  edgeIds: string[];
  targetNodeId: string;
  reachesCrownJewel: boolean;
}

export interface ConduitStatus {
  edge: ConduitEdge;
  isBlocked: boolean;
  blockingControls: ControlId[];
  isTraversedInBaseline: boolean;
  isTraversedActive: boolean;
  isMitigatedOnScenarioPath: boolean;
}

export interface SimulationResult {
  scenario: BreachScenario;
  enabledControls: ControlId[];
  reachableNodeIds: string[];
  baselineReachableNodeIds: string[];
  protectedNodeIds: string[];
  crownJewelsExposed: string[];
  baselineCrownJewelsExposed: string[];
  survivingPaths: AttackPath[];
  baselinePaths: AttackPath[];
  blockedPaths: AttackPath[];
  shortestPathsByTarget: Record<string, AttackPath>;
  violatedZones: ZoneId[];
  baselineViolatedZones: ZoneId[];
  conduitStatuses: ConduitStatus[];
  activeViolatedConduitIds: string[];
  mitigatedConduitIds: string[];
  blastRadiusPct: number;
  baselineBlastRadiusPct: number;
  riskScore: number;
  baselineRiskScore: number;
  riskDelta: number;
  dwellTimeReductionPoints: number;
  severity: "Critical" | "High" | "Moderate" | "Low";
}
