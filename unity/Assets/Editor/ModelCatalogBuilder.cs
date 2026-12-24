using System;
using System.Collections.Generic;
using System.IO;
using UnityEditor;
using UnityEngine;

namespace Game.EditorTools
{
    // Turns every FBX under Assets/Models into a ModelEntry: a prefab with our material and animator, or a
    // single merged mesh for props, which are drawn by the thousand.
    public static class ModelCatalogBuilder
    {
        static readonly string[] Swaying = { "tree_", "bush", "grass", "flower", "banner" };

        public static ModelEntry[] Build()
        {
            var solid = ModelMaterial("Model", 0f);
            var swaying = ModelMaterial("ModelSway", 1f);
            var entries = new List<ModelEntry>();
            var paths = Directory.Exists(ModelImport.Models) ? Directory.GetFiles(ModelImport.Models, "*.fbx", SearchOption.AllDirectories) : Array.Empty<string>();
            Array.Sort(paths, StringComparer.Ordinal);
            foreach (var file in paths)
            {
                string path = file.Replace('\\', '/');
                string group = Path.GetFileName(Path.GetDirectoryName(path)), id = Path.GetFileNameWithoutExtension(path);
                var model = Generated.Require<GameObject>(path);
                bool sways = Array.Exists(Swaying, s => id.StartsWith(s));
                entries.Add(group == "props"
                    ? new ModelEntry { group = group, id = id, mesh = Merge(id, model), material = sways ? swaying : solid }
                    : WithPrefab(group, id, path, model, solid));
            }
            Debug.Log($"Model catalogue: {entries.Count} models.");
            return entries.ToArray();
        }

        static Material ModelMaterial(string name, float sway)
        {
            var m = Generated.Material(name, "Game/Model");
            m.SetTexture("_BaseMap", AssetDatabase.LoadAssetAtPath<Texture2D>(ModelImport.Models + "palette.png"));
            m.SetTexture("_EmissionMap", AssetDatabase.LoadAssetAtPath<Texture2D>(ModelImport.Models + "palette_emissive.png"));
            m.SetFloat("_Sway", sway);
            m.enableInstancing = true;
            return m;
        }

        static ModelEntry WithPrefab(string group, string id, string path, GameObject model, Material material)
        {
            var copy = (GameObject)PrefabUtility.InstantiatePrefab(model);
            try
            {
                foreach (var r in copy.GetComponentsInChildren<Renderer>(true))
                {
                    var materials = new Material[r.sharedMaterials.Length];
                    Array.Fill(materials, material);
                    r.sharedMaterials = materials;
                }
                var entry = new ModelEntry { group = group, id = id, material = material };
                if (ModelImport.IsAnimated(path))
                {
                    var animator = copy.GetComponent<Animator>();
                    if (!animator) animator = copy.AddComponent<Animator>();
                    animator.runtimeAnimatorController = AnimatorFactory.Build(id, path, copy, out entry.upperLayer);
                    entry.animated = animator.runtimeAnimatorController;
                }
                entry.prefab = PrefabUtility.SaveAsPrefabAsset(copy, $"{Generated.Folder("Prefabs/" + group)}/{id}.prefab");
                return entry;
            }
            finally
            {
                UnityEngine.Object.DestroyImmediate(copy);
            }
        }

        static Mesh Merge(string id, GameObject model)
        {
            var parts = new List<CombineInstance>();
            foreach (var f in model.GetComponentsInChildren<MeshFilter>(true))
                for (int s = 0; s < f.sharedMesh.subMeshCount; s++)
                    parts.Add(new CombineInstance { mesh = f.sharedMesh, subMeshIndex = s, transform = f.transform.localToWorldMatrix });
            var mesh = new Mesh { name = id };
            mesh.CombineMeshes(parts.ToArray(), true, true);
            mesh.RecalculateBounds();
            mesh.UploadMeshData(false);
            return Generated.Mesh(id, mesh);
        }
    }
}
