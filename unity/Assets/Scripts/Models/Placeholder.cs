using UnityEngine;

namespace Game
{
    // Stand-ins for missing models: magenta on purpose, so nobody mistakes them for artwork.
    public static class Placeholder
    {
        static Mesh _block;

        public static GameObject Create(string group, string id, Material material)
        {
            var root = new GameObject($"MISSING {group}/{id}");
            bool actor = group == "characters" || group == "monsters" || group == "beasts";
            Part(root.transform, new Vector3(0f, actor ? 0.9f : 0.5f, 0f), actor ? new Vector3(0.7f, 1.8f, 0.7f) : Vector3.one, material);
            Part(root.transform, new Vector3(0f, actor ? 1.4f : 0.5f, 0.55f), new Vector3(0.2f, 0.2f, 0.5f), material); // which way is front
            return root;
        }

        static void Part(Transform parent, Vector3 position, Vector3 size, Material material)
        {
            var go = new GameObject("Part");
            go.transform.SetParent(parent, false);
            go.transform.localPosition = position - new Vector3(0f, size.y * 0.5f, 0f);
            go.transform.localScale = size;
            go.AddComponent<MeshFilter>().sharedMesh = Block();
            go.AddComponent<MeshRenderer>().sharedMaterial = material;
        }

        // Unit cube standing on the origin.
        public static Mesh Block()
        {
            if (_block) return _block;
            var v = new Vector3[24];
            var n = new Vector3[24];
            var t = new int[36];
            var axes = new[] { Vector3.right, Vector3.left, Vector3.up, Vector3.down, Vector3.forward, Vector3.back };
            for (int f = 0; f < 6; f++)
            {
                Vector3 normal = axes[f];
                Vector3 side = Mathf.Abs(normal.y) > 0.5f ? Vector3.right : Vector3.up;
                Vector3 other = Vector3.Cross(normal, side);
                for (int c = 0; c < 4; c++)
                {
                    float a = c == 1 || c == 2 ? 0.5f : -0.5f, b = c >= 2 ? 0.5f : -0.5f;
                    v[f * 4 + c] = normal * 0.5f + side * a + other * b + Vector3.up * 0.5f;
                    n[f * 4 + c] = normal;
                }
                int o = f * 6, k = f * 4;
                t[o] = k; t[o + 1] = k + 1; t[o + 2] = k + 2;
                t[o + 3] = k; t[o + 4] = k + 2; t[o + 5] = k + 3;
            }
            _block = new Mesh { name = "Placeholder", hideFlags = HideFlags.DontSave };
            _block.SetVertices(v);
            _block.SetNormals(n);
            _block.SetTriangles(t, 0);
            return _block;
        }

        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.SubsystemRegistration)]
        static void ResetStatics() => _block = null;
    }
}
