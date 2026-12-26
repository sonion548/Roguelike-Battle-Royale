using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace Game
{
    // The height field as chunk meshes with biome colours. Built one chunk at a time.
    public sealed class TerrainMeshes
    {
        const int ChunkCells = 32;

        readonly WorldData _world;
        readonly Material _material;
        readonly Transform _parent;
        readonly Color32[] _colors;
        readonly Vector3[] _normals;
        readonly List<Mesh> _meshes = new List<Mesh>();
        readonly int _side;

        public int Built => _meshes.Count;
        public float Progress => _meshes.Count / (float)(_side * _side);

        public TerrainMeshes(WorldData world, Material material, Transform parent)
        {
            _world = world;
            _material = material;
            _parent = parent;
            _side = Mathf.CeilToInt((world.N - 1) / (float)ChunkCells);
            _colors = Colors(world);
            _normals = Normals(world);
        }

        public Color ColorAt(float x, float z) => _colors[Nearest(x, z)];
        public Vector3 NormalAt(float x, float z) => _normals[Nearest(x, z)];

        int Nearest(float x, float z)
        {
            int i = Mathf.Clamp(Mathf.RoundToInt((x + _world.Half) / _world.Cell), 0, _world.N - 1);
            int j = Mathf.Clamp(Mathf.RoundToInt((z + _world.Half) / _world.Cell), 0, _world.N - 1);
            return j * _world.N + i;
        }

        // False once every chunk exists.
        public bool BuildNext()
        {
            int i = _meshes.Count;
            if (i >= _side * _side) return false;
            _meshes.Add(BuildChunk(_world, _colors, _normals, i % _side * ChunkCells, i / _side * ChunkCells, _material, _parent));
            return true;
        }

        public void Dispose()
        {
            foreach (var m in _meshes) Object.Destroy(m);
        }

        static Mesh BuildChunk(WorldData w, Color32[] colors, Vector3[] normals, int i0, int j0, Material material, Transform parent)
        {
            int nx = Mathf.Min(ChunkCells, w.N - 1 - i0) + 1;
            int nz = Mathf.Min(ChunkCells, w.N - 1 - j0) + 1;
            var v = new Vector3[nx * nz];
            var n = new Vector3[nx * nz];
            var c = new Color32[nx * nz];
            for (int j = 0, o = 0; j < nz; j++)
            for (int i = 0; i < nx; i++, o++)
            {
                int k = (j0 + j) * w.N + i0 + i;
                v[o] = new Vector3(-w.Half + (i0 + i) * w.Cell, w.Heights[k], -w.Half + (j0 + j) * w.Cell);
                n[o] = normals[k];
                c[o] = colors[k];
            }

            // The diagonal runs from (i+1, j) to (i, j+1), as in heightAt().
            var t = new int[(nx - 1) * (nz - 1) * 6];
            for (int j = 0, o = 0; j < nz - 1; j++)
            for (int i = 0; i < nx - 1; i++)
            {
                int a = j * nx + i, b = a + 1, d = a + nx, e = d + 1;
                t[o++] = a; t[o++] = d; t[o++] = b;
                t[o++] = b; t[o++] = d; t[o++] = e;
            }

            var mesh = new Mesh { name = $"Terrain {i0},{j0}" };
            mesh.SetVertices(v);
            mesh.SetNormals(n);
            mesh.SetColors(c);
            mesh.SetTriangles(t, 0);
            mesh.UploadMeshData(true);

            var go = new GameObject(mesh.name);
            go.transform.SetParent(parent, false);
            go.AddComponent<MeshFilter>().sharedMesh = mesh;
            var r = go.AddComponent<MeshRenderer>();
            r.sharedMaterial = material;
            r.shadowCastingMode = ShadowCastingMode.Off;
            r.lightProbeUsage = LightProbeUsage.Off;
            r.reflectionProbeUsage = ReflectionProbeUsage.Off;
            return mesh;
        }

        static Vector3[] Normals(WorldData w)
        {
            int n = w.N;
            var H = w.Heights;
            var normals = new Vector3[n * n];
            for (int j = 0; j < n; j++)
            for (int i = 0; i < n; i++)
            {
                int l = j * n + Mathf.Max(0, i - 1), r = j * n + Mathf.Min(n - 1, i + 1);
                int d = Mathf.Max(0, j - 1) * n + i, u = Mathf.Min(n - 1, j + 1) * n + i;
                normals[j * n + i] = new Vector3(H[l] - H[r], 2f * w.Cell, H[d] - H[u]).normalized;
            }
            return normals;
        }

        static Color32[] Colors(WorldData w)
        {
            int n = w.N;
            var colors = new Color32[n * n];
            for (int j = 0; j < n; j++)
            for (int i = 0; i < n; i++)
                colors[j * n + i] = Blend(w, i, j);
            return colors;
        }

        static Color Blend(WorldData w, int i, int j)
        {
            int n = w.N;
            // Average the neighbourhood so biomes fade into each other.
            Color sum = Color.clear;
            float weight = 0f;
            for (int dj = -2; dj <= 2; dj++)
            for (int di = -2; di <= 2; di++)
            {
                int a = Mathf.Clamp(i + di, 0, n - 1), b = Mathf.Clamp(j + dj, 0, n - 1);
                float k = 1f / (1f + di * di + dj * dj);
                sum += Palette.Biomes[w.Biomes[b * n + a]] * k;
                weight += k;
            }
            Color c = sum / weight;

            float h = w.Heights[j * n + i];
            float right = w.Heights[j * n + Mathf.Min(n - 1, i + 1)];
            float up = w.Heights[Mathf.Min(n - 1, j + 1) * n + i];
            float slope = Mathf.Max(Mathf.Abs(right - h), Mathf.Abs(up - h)) / w.Cell;
            c = Color.Lerp(c, Palette.Cliff, Mathf.InverseLerp(0.55f, 1.05f, slope));
            c = Color.Lerp(c, Palette.SeaBed, Mathf.InverseLerp(w.WaterLevel + 0.6f, w.WaterLevel - 1.5f, h));
            c = Color.Lerp(c, Palette.WaterDeep, 0.6f * Mathf.InverseLerp(w.WaterLevel - 1f, w.WaterLevel - 6f, h));
            float tone = 0.94f + 0.12f * Mathf.PerlinNoise(i * 0.31f + 5f, j * 0.31f + 9f);
            return new Color(c.r * tone, c.g * tone, c.b * tone, 1f);
        }
    }
}
