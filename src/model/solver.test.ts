import { describe, expect, it } from "vitest";
import { simulateBreach } from "./solver";
import { ALL_CONTROL_IDS, ASSETS, CONDUITS, PRESETS, SCENARIOS, ZONES } from "./topology";
import type { ControlId, ScenarioId } from "./types";

describe("Synthetic Wind-Farm Topology Integrity", () => {
  it("contains only valid zone and node references in all conduits and scenarios", () => {
    const zoneIds = new Set(ZONES.map((z) => z.id));
    const assetIds = new Set(ASSETS.map((a) => a.id));
    const controlIds = new Set(ALL_CONTROL_IDS);

    for (const asset of ASSETS) {
      expect(zoneIds.has(asset.zone)).toBe(true);
    }
    for (const conduit of CONDUITS) {
      expect(assetIds.has(conduit.from)).toBe(true);
      expect(assetIds.has(conduit.to)).toBe(true);
      expect(conduit.from).not.toBe(conduit.to);
      for (const ctrl of conduit.mitigatedBy) {
        expect(controlIds.has(ctrl)).toBe(true);
      }
    }
    for (const scenario of SCENARIOS) {
      expect(assetIds.has(scenario.entryNodeId)).toBe(true);
      expect(zoneIds.has(scenario.entryZone)).toBe(true);
    }
  });

  it("contains zero real-world employer or proprietary site references", () => {
    const blob = JSON.stringify({ ZONES, ASSETS, CONDUITS, SCENARIOS }).toLowerCase();
    for (const forbidden of ["scottishpower", "iberdrola", "whitelee", "east anglia"]) {
      expect(blob).not.toContain(forbidden);
    }
  });
});

describe("Assume-Breach Graph Solver", () => {
  it("reaches at least one OT Crown Jewel in every baseline (unhardened) scenario", () => {
    for (const scenario of SCENARIOS) {
      const res = simulateBreach(scenario.id, PRESETS.baseline);
      expect(res.survivingPaths.length).toBeGreaterThan(0);
      expect(res.crownJewelsExposed.length).toBeGreaterThan(0);
      expect(res.riskScore).toBeGreaterThanOrEqual(45);
      expect(res.riskDelta).toBe(0);
    }
  });

  it("eliminates all Crown-Jewel exposure under the IEC 62443 Target preset", () => {
    for (const scenario of SCENARIOS) {
      const res = simulateBreach(scenario.id, PRESETS["iec-62443-target"]);
      expect(res.crownJewelsExposed).toEqual([]);
      expect(res.survivingPaths).toEqual([]);
      expect(res.blockedPaths.length).toBe(res.baselinePaths.length);
      expect(res.riskScore).toBeLessThan(20);
      expect(res.riskDelta).toBeLessThan(0);
    }
  });

  it("exhibits monotonic risk and blast-radius reduction when adding any control", () => {
    for (const scenario of SCENARIOS) {
      const base = simulateBreach(scenario.id, []);
      for (const ctrl of ALL_CONTROL_IDS) {
        const withOne = simulateBreach(scenario.id, [ctrl]);
        expect(withOne.riskScore).toBeLessThanOrEqual(base.riskScore);
        expect(withOne.blastRadiusPct).toBeLessThanOrEqual(base.blastRadiusPct);
        expect(withOne.survivingPaths.length).toBeLessThanOrEqual(base.survivingPaths.length);
      }
    }
  });

  it("verifies targeted control isolation on specific scenarios", () => {
    // 1. JIT Vendor Access blocks OEM VPN -> DMZ Jump Host
    const oemJit = simulateBreach("oem-vpn-compromise", ["jit-vendor-access"]);
    expect(oemJit.survivingPaths).toHaveLength(0);
    expect(oemJit.crownJewelsExposed).toHaveLength(0);

    // 2. Physical-Security Air-Gap stops CCTV -> OT Relay pivot
    const cctvAirgap = simulateBreach("phys-contractor-cctv", ["phys-ot-airgap"]);
    expect(cctvAirgap.crownJewelsExposed).toHaveLength(0);

    // 3. Turbine Switch NAC isolates Rogue Maintenance Laptop at Turbine Base
    const rogueNac = simulateBreach("rogue-turbine-laptop", ["turbine-nac"]);
    expect(rogueNac.survivingPaths).toHaveLength(0);
    expect(rogueNac.crownJewelsExposed).toHaveLength(0);

    // 4. Jump-Host MFA blocks Stolen Jump-Host Credentials
    const jumpMfa = simulateBreach("stolen-jumphost-creds", ["jump-host-mfa"]);
    expect(jumpMfa.survivingPaths).toHaveLength(0);
    expect(jumpMfa.crownJewelsExposed).toHaveLength(0);

    // 5. Signed Firmware Verification stops Poisoned Firmware Update
    const fwSigned = simulateBreach("poisoned-firmware", ["signed-firmware"]);
    expect(fwSigned.survivingPaths).toHaveLength(0);
    expect(fwSigned.crownJewelsExposed).toHaveLength(0);

    // 6. Tailgated Substation Badge Panel blocked by Physical-Security Air-Gap
    const badgeAirgap = simulateBreach("tailgated-badge-panel", ["phys-ot-airgap"]);
    expect(badgeAirgap.survivingPaths).toHaveLength(0);
    expect(badgeAirgap.crownJewelsExposed).toHaveLength(0);
  });

  it("reduces dwell-time risk monotonically with Contractual 24h Breach-Notice SLA", () => {
    for (const scenario of SCENARIOS) {
      const withoutSla = simulateBreach(scenario.id, []);
      const withSla = simulateBreach(scenario.id, ["breach-sla-24h"]);
      expect(withSla.dwellTimeReductionPoints).toBeGreaterThan(0);
      expect(withSla.riskScore).toBeLessThan(withoutSla.riskScore);
      expect(withSla.riskDelta).toBe(-withSla.dwellTimeReductionPoints);
    }
  });

  it("terminates deterministically without infinite loops even on cyclic paths", () => {
    const start = performance.now();
    for (const scenario of SCENARIOS) {
      const r1 = simulateBreach(scenario.id as ScenarioId, [] as ControlId[]);
      const r2 = simulateBreach(scenario.id as ScenarioId, [] as ControlId[]);
      expect(r1.riskScore).toBe(r2.riskScore);
      expect(r1.survivingPaths.length).toBe(r2.survivingPaths.length);
      for (const path of r1.survivingPaths) {
        // Every path must be a simple path (no repeated nodes)
        expect(new Set(path.nodes).size).toBe(path.nodes.length);
      }
    }
    const elapsedMs = performance.now() - start;
    expect(elapsedMs).toBeLessThan(500);
  });
});

describe("Shortest Paths, Protected Assets & Partial Mitigations", () => {
  it("computes shortest surviving paths for every reachable non-entry target", () => {
    const res = simulateBreach("oem-vpn-compromise", []);
    const nonEntryReachable = res.reachableNodeIds.filter(
      (id) => id !== res.scenario.entryNodeId
    );
    for (const targetId of nonEntryReachable) {
      const sp = res.shortestPathsByTarget[targetId];
      expect(sp).toBeDefined();
      expect(sp.nodes[0]).toBe(res.scenario.entryNodeId);
      expect(sp.nodes[sp.nodes.length - 1]).toBe(targetId);
    }
  });

  it("tracks newly shielded (protected) assets when controls sever lateral conduits", () => {
    const mitigated = simulateBreach("phys-contractor-cctv", ["phys-ot-airgap"]);
    expect(mitigated.protectedNodeIds).toContain("ot-substation-rtu");
    expect(mitigated.protectedNodeIds).toContain("ctrl-hmi");
    expect(mitigated.protectedNodeIds).toContain("ctrl-scada");
    expect(mitigated.mitigatedConduitIds.length).toBeGreaterThan(0);
  });

  it("supports partial mitigation on CCTV contractor pivot (JIT stops remote entry)", () => {
    const withJit = simulateBreach("phys-contractor-cctv", ["jit-vendor-access"]);
    expect(withJit.survivingPaths).toHaveLength(0);
    expect(withJit.reachableNodeIds).toEqual(["sup-phys-contractor"]);
    expect(withJit.mitigatedConduitIds).toContain("c-contractor-cctv");
  });

  it("throws cleanly on unknown scenario identifiers", () => {
    expect(() => simulateBreach("not-a-scenario" as ScenarioId, [])).toThrow(
      /Unknown scenario/
    );
  });
});
