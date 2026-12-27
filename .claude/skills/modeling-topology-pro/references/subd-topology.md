# Subdivision topology patterns

- **Cylinders:** segment count divisible by 4 (8, 12, 16, 24, 32) so you can attach loops cleanly;
  more segments where silhouette matters.
- **Holes in flat surfaces:** surround with a quad grid ring; match the hole's segment count to the
  surrounding quad edges (8 segments → a 3×3-quad patch, etc.).
- **T-junction / branching:** route extra loops into poles on flat areas.
- **Terminating loops:** use 3-to-1 or 2-to-1 reduction patterns away from curvature.
- **Support loops:** distance controls sharpness — close = sharp, far = soft.
- **Creases:** quick sharpness without extra loops; check engine/exporter support.
- **Checking:** subdivide level 2 + matcap; look for pinching, wobble and stretch.
