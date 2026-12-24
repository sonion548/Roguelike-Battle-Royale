using System.IO;
using UnityEditor;
using UnityEngine;

namespace Game.EditorTools
{
    // Assets made by code live in Assets/Generated. They are updated in place, so their GUIDs stay the same.
    public static class Generated
    {
        public const string Root = "Assets/Generated";

        public static string Folder(string name)
        {
            string path = name.Length == 0 ? Root : $"{Root}/{name}";
            Directory.CreateDirectory(path);
            return path;
        }

        // Loads the asset at `path`, or creates it empty.
        public static T Asset<T>(string path) where T : ScriptableObject
        {
            var asset = AssetDatabase.LoadAssetAtPath<T>(path);
            if (asset) return asset;
            Directory.CreateDirectory(Path.GetDirectoryName(path));
            asset = ScriptableObject.CreateInstance<T>();
            AssetDatabase.CreateAsset(asset, path);
            return asset;
        }

        public static Material Material(string name, string shaderName)
        {
            var shader = Shader.Find(shaderName);
            if (!shader) throw new FileNotFoundException($"Shader '{shaderName}' is missing or does not compile.");
            string path = $"{Folder("Materials")}/{name}.mat";
            var m = AssetDatabase.LoadAssetAtPath<Material>(path);
            if (!m)
            {
                m = new Material(shader);
                AssetDatabase.CreateAsset(m, path);
            }
            m.shader = shader;
            EditorUtility.SetDirty(m);
            return m;
        }

        public static Mesh Mesh(string name, Mesh source)
        {
            string path = $"{Folder("Meshes")}/{name}.asset";
            var mesh = AssetDatabase.LoadAssetAtPath<Mesh>(path);
            if (!mesh)
            {
                AssetDatabase.CreateAsset(source, path);
                return source;
            }
            EditorUtility.CopySerialized(source, mesh);
            mesh.name = name;
            EditorUtility.SetDirty(mesh);
            Object.DestroyImmediate(source);
            return mesh;
        }

        public static T Require<T>(string path) where T : Object
        {
            var asset = AssetDatabase.LoadAssetAtPath<T>(path);
            if (!asset) throw new FileNotFoundException($"Missing asset: {path}");
            return asset;
        }
    }
}
