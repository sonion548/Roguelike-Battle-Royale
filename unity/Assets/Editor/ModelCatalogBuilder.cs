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
        const string FarSuffix = "_lod1";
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
                if (group != "props" && id.EndsWith(FarSuffix)) continue; // goes into the prefab of the full model
                bool sways = Array.Exists(Swaying, s => id.StartsWith(s));
                bool merged = group == "props" || group == "cards";
                entries.Add(merged
                    ? new ModelEntry { group = group, id = id, mesh = Merge(group == "cards" ? "card_" + id : id, model), material = sways ? swaying : solid }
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
                AddFar(copy, path);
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

        // Puts the meshes of <id>_lod1.fbx beside the full ones, on the same bones. Rig.cs shows one set or the other.
        static void AddFar(GameObject near, string path)
        {
            var model = AssetDatabase.LoadAssetAtPath<GameObject>(path.Replace(".fbx", FarSuffix + ".fbx"));
            if (!model) return;
            var far = UnityEngine.Object.Instantiate(model);
            var root = new GameObject(Rig.FarName).transform;
            root.SetParent(near.transform, false);
            foreach (var r in far.GetComponentsInChildren<Renderer>(true))
            {
                if (r is SkinnedMeshRenderer skin)
                {
                    skin.bones = Array.ConvertAll(skin.bones, b => Bone(near, b, path));
                    skin.rootBone = skin.rootBone ? Bone(near, skin.rootBone, path) : null;
                    r.transform.SetParent(root, false);
                }
                else r.transform.SetParent(Bone(near, r.transform.parent, path), false);
                r.name = Rig.FarName;
            }
            UnityEngine.Object.DestroyImmediate(far);
        }

        static Transform Bone(GameObject near, Transform bone, string path)
        {
            if (bone.parent == null) return near.transform;
            return Rig.FindDeep(near.transform, bone.name) ?? throw new Exception($"{path}: the far model has a bone '{bone.name}' that the full model does not have.");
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
            MeshUtility.SetMeshCompression(mesh, ModelImporterMeshCompression.Medium); // smaller download
            return Generated.Mesh(id, mesh);
        }
    }
}
