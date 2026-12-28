import React from "react";
import { ASSETS, ZONES } from "../model/topology";
import type { AssetNode, ConduitStatus, SimulationResult, ZoneId } from "../model/types";

interface TopologyMapProps {
  result: SimulationResult;
  selectedNodeId: string;
  onSelectNode: (nodeId: string) => void;
}

const ZONE_FILL: Record<ZoneId, string> = {
  "enterprise-suppliers": "var(--zone-sup)",
  dmz: "var(--zone-dmz)",
  control: "var(--zone-ctrl)",
  "field-ot": "var(--zone-ot)",
  physical: "var(--zone-phys)",
};

const ASSET_BY_ID = new Map<string, AssetNode>(ASSETS.map((a) => [a.id, a]));

function computeCurve(from: AssetNode, to: AssetNode): { d: string; midX: number; midY: number } {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  // Offset start/end slightly toward target so arrowheads clear the node box
  const nodeHalfH = 23;
  const nodeHalfW = 78;

  let sx = from.x;
  let sy = from.y;
  let tx = to.x;
  let ty = to.y;

  if (Math.abs(dy) > 30) {
    sy = from.y + (dy > 0 ? nodeHalfH : -nodeHalfH);
    ty = to.y + (dy > 0 ? -nodeHalfH - 4 : nodeHalfH + 4);
  } else {
    sx = from.x + (dx > 0 ? nodeHalfW : -nodeHalfW);
    tx = to.x + (dx > 0 ? -nodeHalfW - 4 : nodeHalfW + 4);
  }

  // Long cross-layer jump (e.g. Phys-Sec Contractor -> CCTV on right edge) curves gently outward
  const isLongRightEdge = Math.abs(dy) > 350 && from.x > 850 && to.x > 850;
  const cx = isLongRightEdge ? Math.max(sx, tx) + 74 : (sx + tx) / 2 + (Math.abs(dy) < 20 ? 0 : dx * 0.08);
  const cy = isLongRightEdge ? (sy + ty) / 2 : (sy + ty) / 2 + (Math.abs(dy) < 20 ? -24 : 0);

  const midX = 0.25 * sx + 0.5 * cx + 0.25 * tx;
  const midY = 0.25 * sy + 0.5 * cy + 0.25 * ty;

  return {
    d: `M ${sx} ${sy} Q ${cx} ${cy} ${tx} ${ty}`,
    midX,
    midY,
  };
}

export const TopologyMap: React.FC<TopologyMapProps> = ({
  result,
  selectedNodeId,
  onSelectNode,
}) => {
  const reachableSet = new Set(result.reachableNodeIds);
  const protectedSet = new Set(result.protectedNodeIds);
  const entryId = result.scenario.entryNodeId;

  // Render idle edges first, mitigated second, active breach edges on top
  const sortedConduits: ConduitStatus[] = [...result.conduitStatuses].sort((a, b) => {
    const rank = (c: ConduitStatus) =>
      c.isTraversedActive ? 3 : c.isMitigatedOnScenarioPath ? 2 : 1;
    return rank(a) - rank(b);
  });

  return (
    <div className="map-wrap">
      <svg
        className="topology-svg"
        viewBox="0 0 1040 616"
        role="img"
        aria-label="Synthetic wind-farm IEC 62443 zone and conduit attack-path map"
      >
        <defs>
          <marker id="arrow-danger" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--danger)" />
          </marker>
          <marker id="arrow-success" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--success)" />
          </marker>
          <marker id="arrow-idle" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--text-subtle)" opacity="0.45" />
          </marker>
        </defs>

        {/* IEC 62443 / Purdue Zone Bands */}
        {ZONES.map((zone) => {
          const violated = result.violatedZones.includes(zone.id);
          return (
            <g key={zone.id}>
              <rect
                x={10}
                y={zone.bandY}
                width={1020}
                height={zone.bandHeight}
                rx={12}
                fill={ZONE_FILL[zone.id]}
                stroke={violated ? "var(--danger)" : "var(--border)"}
                strokeOpacity={violated ? 0.5 : 0.9}
                strokeWidth={violated ? 1.5 : 1}
              />
              <text
                x={22}
                y={zone.bandY + 17}
                fontSize="10.5"
                fontWeight="700"
                fill="var(--text-muted)"
                letterSpacing="0.04em"
              >
                {zone.purdueLevel.toUpperCase()} · {zone.name.toUpperCase()}
              </text>
              <text
                x={1016}
                y={zone.bandY + 17}
                textAnchor="end"
                fontSize="10"
                fontWeight="600"
                fill={violated ? "var(--danger)" : "var(--text-subtle)"}
              >
                {violated ? `BREACHED · ${zone.iecZone}` : zone.iecZone}
              </text>
            </g>
          );
        })}

        {/* Conduits */}
        {sortedConduits.map((cs) => {
          const from = ASSET_BY_ID.get(cs.edge.from);
          const to = ASSET_BY_ID.get(cs.edge.to);
          if (!from || !to) return null;

          const { d, midX, midY } = computeCurve(from, to);
          const cls = cs.isTraversedActive
            ? "edge-active"
            : cs.isMitigatedOnScenarioPath
              ? "edge-mitigated"
              : "edge-idle";
          const marker = cs.isTraversedActive
            ? "url(#arrow-danger)"
            : cs.isMitigatedOnScenarioPath
              ? "url(#arrow-success)"
              : "url(#arrow-idle)";

          return (
            <g key={cs.edge.id}>
              <path d={d} className={cls} markerEnd={marker} />
              {cs.isMitigatedOnScenarioPath && (
                <g transform={`translate(${midX}, ${midY})`}>
                  <rect
                    x={-26}
                    y={-9}
                    width={52}
                    height={18}
                    rx={9}
                    fill="var(--bg-elevated)"
                    stroke="var(--success)"
                    strokeWidth={1.3}
                  />
                  <text
                    x={0}
                    y={3.5}
                    textAnchor="middle"
                    fontSize="9"
                    fontWeight="800"
                    fill="var(--success)"
                  >
                    BLOCKED
                  </text>
                </g>
              )}
            </g>
          );
        })}

        {/* Asset Nodes */}
        {ASSETS.map((node) => {
          const isEntry = node.id === entryId;
          const isReached = reachableSet.has(node.id);
          const isProtected = protectedSet.has(node.id);
          const isSelected = node.id === selectedNodeId;

          const strokeColor = isEntry
            ? "var(--danger)"
            : isReached
              ? "var(--danger)"
              : isProtected
                ? "var(--success)"
                : isSelected
                  ? "var(--accent)"
                  : "var(--node-stroke)";

          const strokeWidth = isSelected ? 2.6 : isEntry || isReached || isProtected ? 2 : 1.2;

          return (
            <g
              key={node.id}
              className="node-group"
              transform={`translate(${node.x - 78}, ${node.y - 23})`}
              onClick={() => onSelectNode(node.id)}
            >
              <rect
                className="node-rect"
                width={156}
                height={46}
                rx={9}
                fill="var(--node-bg)"
                stroke={strokeColor}
                strokeWidth={strokeWidth}
              />
              {/* Status accent bar */}
              <rect
                x={0}
                y={0}
                width={5}
                height={46}
                rx={2.5}
                fill={
                  isReached
                    ? "var(--danger)"
                    : isProtected
                      ? "var(--success)"
                      : node.isCrownJewel
                        ? "var(--warning)"
                        : "var(--border-strong)"
                }
              />
              <text
                x={13}
                y={20}
                fontSize="11.5"
                fontWeight="700"
                fill="var(--text)"
              >
                {node.shortName}
              </text>
              <text
                x={13}
                y={35}
                fontSize="9.5"
                fill="var(--text-muted)"
              >
                {node.isCrownJewel ? "★ Crown Jewel" : node.criticality.toUpperCase() + " ASSET"}
              </text>

              {isEntry && (
                <g transform="translate(106, -9)">
                  <rect width={46} height={16} rx={8} fill="var(--danger)" />
                  <text x={23} y={11} textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#fff">
                    ENTRY
                  </text>
                </g>
              )}

              {!isEntry && isProtected && (
                <g transform="translate(96, -9)">
                  <rect width={56} height={16} rx={8} fill="var(--success)" />
                  <text x={28} y={11} textAnchor="middle" fontSize="8" fontWeight="800" fill="#fff">
                    SHIELDED
                  </text>
                </g>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
};
