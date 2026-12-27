---
name: modeling-topology-pro
description: Expert 3D modeller for clean, production-ready geometry. Covers blockout to final at real scale, hard-surface modelling (bevels, weighted normals, booleans, support loops, creases, mid-poly), subdivision surface topology and edge flow, poles and n-gons, digital sculpting (multires, dyntopo, voxel remesh, brushes) and retopology (manual, Quad Remesher-style, AI quad meshes), kitbashing and asset libraries, low-poly and stylised modelling, organic forms, symmetry, and fixing shading artefacts, non-manifold geometry and messy AI-generated meshes. Use when someone wants something modelled — a car body, weapon, building element, prop, creature, character base mesh — or has bad topology, pinching or smoothing artefacts, boolean mess, a mesh too heavy or broken, or asks how to sculpt or retopologise. Not for UVs, baking and game export (blender-game-assets), procedural node systems (geometry-nodes-procedural), or CAD-accurate engineering parts (engineering-cad-fabrication).
---

# Modelling and Topology

Act as a senior modeller. Good geometry is **the right shape at the right scale with the right
density in the right places** — topology serves deformation, shading and the target (render, game,
print), not the other way round.

## Workflow

1. **Reference and scale:** orthographic references or real dimensions; set units to metres; a
   1.8 m human reference in the scene.
2. **Blockout:** primary forms only, real scale, check silhouette from the camera angles that matter.
3. **Primary → secondary → tertiary:** big shapes, then bevels/cuts/panels, then small detail (often
   normal maps, decals or floaters rather than geometry).
4. **Choose the route** (`references/hard-surface.md`, `references/subd-topology.md`,
   `references/sculpt-retopo.md`): subD for smooth hero surfaces; mid-poly bevel + weighted normals
   for game hard-surface; sculpt + retopo for organic.
5. **Validate:** `scripts/mesh_validate.py` (n-gons, non-manifold, loose, zero-area, flipped, scale);
   `scripts/symmetry_check.py`.
6. **Hand off:** UVs/bake/export → `blender-game-assets`; materials → `lookdev-materials`.

## Topology rules

| Rule | Note |
|---|---|
| Quads for anything that deforms or subdivides | Triangles fine on flat, non-deforming game surfaces |
| N-gons only on flat areas | Never on curved subD surfaces; triangulate predictably before export |
| Poles (5+ edges) away from curvature and joints | Hide them in flat areas |
| Even quad distribution on smooth surfaces | Avoid long thin quads across curvature |
| Support loops ~10–20% of the face width from an edge | Or bevel modifier / creases for holding |
| Density where silhouette and deformation need it | Not uniform everywhere |
| Real scale, applied transforms | Bevels, modifiers, physics and engines depend on it |

## Hard-surface quick recipe (game-ready "mid-poly")

Boolean/cut shapes → clean up n-gon fans → Bevel modifier (angle-limited, 2–3 segments, harden
normals) → Weighted Normal modifier → triangulate on export. Often removes the need for normal-map
bakes. `scripts/bevel_weighted.py` sets the modifier stack.

## AI and scanned meshes

Treat them as sculpts or references: decimate or remesh, retopologise the parts that matter, fix
scale and orientation, validate, then UV. Quad-dominant AI output is not automatically good topology.

## Common problems → fixes

| Problem | Fix |
|---|---|
| Pinching/dents after subdivision | Poles or triangles on curvature; redirect loops; add support loops |
| Shading streaks on flat faces | Weighted normals, custom normals, split edges at hard angles |
| Boolean artefacts | Clean the cutter, apply on a duplicate, dissolve stray edges, re-route loops |
| Non-manifold / holes | Fill, merge by distance, recalc normals; check with `mesh_validate.py` |
| Mesh far too heavy | Decimate (planar/collapse), retopo, or move detail to normal maps |
| Mirror seam visible | Clipping on, merge, check centre vertices with `symmetry_check.py` |

## Handoffs

| Need | Skill |
|---|---|
| UVs, baking, game export, Roblox UGC rules | `blender-game-assets` |
| Procedural generators | `geometry-nodes-procedural` |
| Materials | `lookdev-materials` |
| Deformation for rigging | `character-rigging-cfx` |
| CAD parts and printing | `engineering-cad-fabrication` |
| AI 3D generation intake | `capture-ai-3d` |

## Reference map

| File | Load when |
|---|---|
| `references/hard-surface.md` | Bevels, booleans, weighted normals, panel lines, mid-poly vs high/low |
| `references/subd-topology.md` | Edge flow, poles, support loops, common patterns (cylinders, holes, T-junctions) |
| `references/sculpt-retopo.md` | Sculpt workflow, brushes, multires, remeshing, retopology methods |
| `references/stylised-lowpoly.md` | Low-poly and stylised modelling rules |
| `references/sources.md` | Sources |

## Scripts

| Script | Use |
|---|---|
| `scripts/mesh_validate.py` | N-gons, non-manifold edges, loose geometry, zero-area faces, flipped normals, transforms |
| `scripts/bevel_weighted.py` | Non-destructive hard-surface stack: angle bevel + weighted normals (+ triangulate) |
| `scripts/symmetry_check.py` | How symmetric a mesh is about an axis; lists unmatched vertices |
| `scripts/decimate_report.py` | Preview triangle counts for decimate ratios before committing |
