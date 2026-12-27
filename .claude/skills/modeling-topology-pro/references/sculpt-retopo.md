# Sculpting and retopology

## Sculpt workflow
Blockout (base mesh or voxel remesh) → primary forms (large brushes: Clay Strips, Grab, Move) →
voxel remesh to even density → secondary (Crease, Draw Sharp, Inflate) → multires for tertiary
(pores, wrinkles) → bake normals/displacement to the retopo mesh.
Blender 5.0 improved Multiresolution; 5.2 added Scene Project brush and better attribute
preservation in voxel remesh.

## Retopology methods
| Method | When |
|---|---|
| Manual (snap to face, poly build, shrinkwrap) | Characters for animation, hero assets |
| Auto quad remeshers (e.g. Quad Remesher, Instant Meshes, Blender QuadriFlow) | Props, statues, quick drafts |
| AI quad output (some generators give quad-dominant meshes) | Blockouts — still check edge flow |
| Decimate | Static, non-deforming background assets |

Targets: deformation loops for anything rigged (`character-rigging-cfx`); polycount per target
(`game-realtime-3d`).
