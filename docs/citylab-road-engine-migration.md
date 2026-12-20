# Citylab road engine migration — isolated Road Lab
Source: SumoSk/Citylab main, Citylab/assets/run-ZMzjl2hB.js (2,807,149 characters when inspected), with index-DZkWEbvg.js, index-tC0SasNC.js, watchedWorker-B5SHLm9W.js and hh2-unified-map.js imports. The source is a compiled bundle, not an independently reusable road module. No package.json or run bundle source map was found at the checked paths.

## Verified integration boundaries
- Citylab engine groundShot() returns {net: mn(this.map), buildings: this.buildings(), waters: this.waters()}; setGround() deserializes and recompiles. Do not replace SM City buildings or waters with these fields.
- Road draw operations include kind, cls, points, sections, optional start/end anchors and flags; sections carry directional lane counts. The draw helper ut() resolves elevation profiles, endpoint anchors and applies draw operations through the existing graph.
- Citylab graph reads contain line.zs (sampled elevation). Its height controls, ramp calculations, bridge/tunnel classifications and underground glass rendering are present in the bundle.
- The bundle also includes roundabout, freehand, lane editing, priority, snap, section, upgrade, undo/redo controls and diamond/cloverleaf examples.
- SM City uses node/edge/portal IDs, live parking and intelligence, worker snapshots and its own 3D renderer. A direct replacement of its graph without a compatible traffic/portal contract is unsafe.

## Required migration (not yet implemented)
1. Obtain original modules or isolate the actual Citylab road engine and its dependencies; retain exact source provenance and applicable notices.
2. Establish a testable API for road commands, compiled lanes, connectors, elevations, lane direction and geometry. Preserve Citylab road behavior, not merely visual approximations.
3. Integrate drawing modes, snap, upgrades, demolition, roundabouts, lane editing, priorities, ramps, bridges, tunnels and undo/redo in the SM City Road Lab UI.
4. Bridge lane and portal semantics to SM City traffic, parking, population, F1, tourists and economic simulation; preserve stable IDs and active-trip behavior during edits.
5. Render actual 3D road profiles, junctions, lane markings, vehicles, bridge supports and tunnel view in the SM City renderer.
6. Keep experimental saves separate and require server-verified creator access. Do not alter production saves or main until validated.
7. Test grade-separated crossings without false junctions, ramp traversal, underground travel, merges, lane editing, building access, demolition, save/restore and browser performance. Compare original Citylab behavior and existing SM City regression baseline.

The existing lab/full-gameplay branch remains the fallback; this branch is not a completed port or a deployment.
