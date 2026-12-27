# Hard-surface

## Routes
| Route | Use | Notes |
|---|---|---|
| SubD with support loops/creases | Hero renders, smooth automotive/product surfaces | Clean quads; more polygons |
| Mid-poly (bevel + weighted normals) | Games, real-time | No high/low bake needed for most bevels |
| High-to-low bake | Games with lots of fine detail | Model high, retopo low, bake normals |
| CAD/NURBS (Plasticity, Fusion) → mesh | Precise industrial parts | Tessellate with care (`engineering-cad-fabrication`) |

## Booleans
Keep cutters as separate objects in a "Cutters" collection (non-destructive); use Exact solver;
apply on a duplicate only when final; then clean up n-gon fans and stray vertices.

## Bevels
Angle-limited bevel modifier: width relative to object size (real chamfers are rarely <1 mm on
props); 2–3 segments + harden normals; profile 0.5 (round) or 1 (chamfer). Bevel every visible edge —
nothing real is razor-sharp.

## Panel lines and details
Cut with booleans or inset+extrude, or use normal-map decals/trim sheets for small lines.

## Shading
Weighted Normal modifier (face area mode, keep sharp) after bevel; mark sharp edges at real creases.
