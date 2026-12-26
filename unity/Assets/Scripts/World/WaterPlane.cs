using UnityEngine;
using UnityEngine.Rendering;

namespace Game
{
    // One large quad at water level plus the height map its shader reads.
    public sealed class WaterPlane
    {
        static readonly int HeightMap = Shader.PropertyToID("_HeightMap");
        static readonly int WorldSize = Shader.PropertyToID("_WorldSize");
        static readonly int Level = Shader.PropertyToID("_Level");

        readonly Mesh _mesh;
        readonly Texture2D _heights;

        public WaterPlane(WorldData w, Material material, Transform parent)
        {
            float r = w.Size * 2.5f;
            var mesh = new Mesh { name = "Water" };
            mesh.SetVertices(new[] { new Vector3(-r, 0, -r), new Vector3(-r, 0, r), new Vector3(r, 0, r), new Vector3(r, 0, -r) });
            mesh.SetTriangles(new[] { 0, 1, 2, 0, 2, 3 }, 0);
            mesh.bounds = new Bounds(Vector3.zero, new Vector3(2f * r, 1f, 2f * r));

            _mesh = mesh;
            _heights = BuildHeightMap(w);

            var go = new GameObject("Water");
            go.transform.SetParent(parent, false);
            go.transform.localPosition = new Vector3(0f, w.WaterLevel, 0f);
            go.AddComponent<MeshFilter>().sharedMesh = mesh;
            var renderer = go.AddComponent<MeshRenderer>();
            renderer.shadowCastingMode = ShadowCastingMode.Off;
            renderer.sharedMaterial = material;

            material.SetTexture(HeightMap, _heights);
            material.SetFloat(WorldSize, w.Size);
            material.SetFloat(Level, w.WaterLevel);
        }

        public void Dispose()
        {
            Object.Destroy(_mesh);
            Object.Destroy(_heights);
        }

        // Half floats: filterable in every WebGL 2 browser, unlike full floats.
        static Texture2D BuildHeightMap(WorldData w)
        {
            var tex = new Texture2D(w.N, w.N, TextureFormat.RHalf, false, true)
            {
                name = "Terrain heights", wrapMode = TextureWrapMode.Clamp, filterMode = FilterMode.Bilinear,
            };
            var half = new ushort[w.Heights.Length];
            for (int i = 0; i < half.Length; i++) half[i] = Mathf.FloatToHalf(w.Heights[i]);
            tex.SetPixelData(half, 0);
            tex.Apply(false, true);
            return tex;
        }
    }
}
