<p align="center">
  <img src="docs/media/banner.svg" alt="OT Breach Sim — Interactive wind-farm OT supplier assume-breach and blast-radius simulator" width="100%" />
</p>

<p align="center">
  <img src="docs/media/overview-breach.png" alt="OT Breach Sim showing an active OEM Maintenance VPN assume-breach scenario across IEC 62443 zones in dark mode" width="100%" />
</p>

## Project Status

- **Stage:** v1 Shipped
- **Last updated:** 2026-12-28

**Working now**

- The static web app models a synthetic wind farm and runs six assume-breach scenarios with live what-if control toggles.
- A deterministic graph solver reports attack paths, blast radius, violated IEC 62443 zones and conduits, and a risk score.
- The README records 12/12 unit tests passed and a successful production build.

**Up next**

- No next milestone is recorded in this repository.

## What it is & why it exists

Operational technology (OT) wind farms depend on a web of third-party suppliers—turbine OEMs, SCADA vendors, firewall MSPs, firmware pipelines, and physical-security contractors. When one supplier is compromised, the real question is not *if* an entry point exists, but **how far the blast radius reaches** across IEC 62443 zones and conduits before technical or contractual controls stop it.

**OT Breach Sim** is an interactive, client-side web application that models a **100% synthetic 12-turbine reference wind farm** grounded in public IEC 62443, Purdue Model, NCSC CAF, and CISA ICS concepts:

- **Assume-breach scenarios across digital and physical entry points:** Explore compromises starting from an OEM remote-support VPN, a physical-security CCTV contractor, a tailgated substation badge panel, a rogue maintenance laptop at a turbine base, stolen DMZ jump-host credentials, or a poisoned firmware pipeline.
- **Live "What-If" control toggles:** Turn technical controls (Jump-Host MFA, JIT Vendor Access, Unidirectional Data Diode, Physical-Security-to-OT Air-Gap, Signed Firmware Verification, Turbine Switch NAC) and governance controls (Contractual 24h Breach-Notice SLA) on or off and watch attack paths, blast radius, and risk score recalculate immediately.
- **Deterministic graph solver:** Computes all simple attack paths, shortest paths, violated IEC 62443 zones and conduits, newly shielded assets, and monotonic risk deltas with zero external backend required.
- **Interactive Asset Inspector & Dark/Light UI:** Click any asset in the topology map to inspect its IEC 62443 zone, supplier dependency, criticality, and incoming/outgoing conduit status on desktop or mobile.

## How it works

The simulator separates the wind-farm reference architecture into five IEC 62443 / Purdue layers—**Enterprise & Suppliers (Level 4–5)**, **Industrial DMZ (Level 3.5)**, **Site Control (Level 2–3)**, **Field OT (Level 0–1)**, and **Physical Security**—connected by typed conduits. Selecting a scenario runs a cycle-safe depth-first graph solver over active conduits and compares the result against an unhardened baseline.

```mermaid
flowchart TB
  subgraph Z5["Level 4–5 · Enterprise & Suppliers"]
    OEM[OEM Support VPN]
    SCADAV[SCADA Telemetry]
    FW[Firmware Pipeline]
    PHYS[Phys-Sec Contractor]
  end

  subgraph Z4["Level 3.5 · Industrial DMZ"]
    JH[DMZ Jump Host]
    DIODE[Telemetry / Data Diode]
    PATCH[Patch Staging]
  end

  subgraph Z3["Level 2–3 · Site Control"]
    EWS[Engineering WS ★]
    SCADA[SCADA Server ★]
    HIST[OT Historian]
    HMI[Local HMI]
  end

  subgraph Z1["Level 0–1 · Field OT"]
    PLC[Turbine Nacelle PLCs ★]
    RTU[Substation RTUs & Relays ★]
  end

  subgraph Z0["Physical Security & Site Access"]
    CCTV[CCTV / NVR Net]
    BADGE[Badge Panel & Doors]
    LAPTOP[Maint. Laptop / USB]
  end

  OEM --> JH
  SCADAV --> DIODE
  FW --> PATCH
  PHYS --> CCTV

  JH --> EWS & SCADA
  DIODE --> HIST --> SCADA
  PATCH --> EWS & SCADA

  EWS --> PLC
  SCADA --> PLC & RTU
  HMI --> SCADA & RTU

  CCTV --> BADGE & RTU
  BADGE --> HMI & RTU
  LAPTOP --> PLC --> SCADA
```

## How to run

```bash
git clone https://github.com/CowPat101/ot-breach-sim.git
cd ot-breach-sim
npm install && npm run dev
```

<details>
<summary>Build, test, and URL parameters</summary>

- **Run unit tests:** `npm test`
- **Build static production bundle:** `npm run build` (outputs to `dist/`)
- **Preview production build:** `npm run preview`
- **Deep-link query parameters:**
  - `?scenario=` — `oem-vpn-compromise`, `phys-contractor-cctv`, `tailgated-badge-panel`, `rogue-turbine-laptop`, `stolen-jumphost-creds`, `poisoned-firmware`
  - `?preset=` — `baseline` or `target` (IEC 62443 Target)
  - `?theme=` — `dark` or `light`

</details>

## Verification & build metrics

| Check | Result | Notes |
| --- | --- | --- |
| Unit tests (`npm test`) | **12 / 12 passed** | Vitest solver suite covering all 6 scenarios, control isolation, monotonic risk reduction, dwell-time SLA, cycle safety, and synthetic-only topology integrity (32 ms) |
| Production build (`npm run build`) | **Passed** | TypeScript strict check + Vite static bundle in 0.93 s |
| Bundle footprint (`dist/`) | **276.2 kB raw** | **85.2 kB gzip** total (`index.html` 0.32 kB, CSS 2.57 kB, JS 82.27 kB) |

## Visual gallery

### Controls enabled — blast radius collapsed

![OT Breach Sim with IEC 62443 Target controls enabled showing blocked conduits and shielded crown jewels](docs/media/what-if-mitigated.png)
*Enabling the IEC 62443 Target preset severs lateral conduits in green, shields all four OT Crown Jewels, and drops OEM VPN risk from 75/100 to 4/100.*

### Light mode — Physical-Security Contractor / CCTV Pivot

![OT Breach Sim in light mode showing the Physical Security Contractor to CCTV and Substation Relay pivot](docs/media/cctv-pivot-light.png)
*Light-theme view of the Physical-Security Contractor / CCTV Pivot reaching substation relays, local HMI, and SCADA over an unsegmented switch trunk.*

## Disclaimer

All site topologies, asset names, conduits, and supplier dependencies in this repository are **100% synthetic** and created strictly for educational, architecture-review, and tabletop exercise purposes using public IEC 62443, Purdue, NCSC, and CISA ICS principles.

## License

MIT — see [LICENSE](LICENSE).
