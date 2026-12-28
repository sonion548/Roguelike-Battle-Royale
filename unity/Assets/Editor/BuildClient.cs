using System;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEngine;

namespace Game.EditorTools
{
    // Batch mode entry points:
    //   Unity -batchmode -nographics -quit -projectPath unity -buildTarget WebGL -executeMethod BuildClient.Run
    // imports the models, makes every generated asset and the scene, and builds into public/unity.
    // Class without namespace: see BuildClient below.
    public static class ClientBuilder
    {
        const string Output = "../public/unity";

        public static void Setup()
        {
            AssetDatabase.Refresh();
            ProjectSetup.Apply();
            RenderSetup.Apply();
            var assets = SceneFactory.Assets(ModelCatalogBuilder.Build());
            SceneFactory.BuildScene(assets, RenderSetup.PostProfile());
            AssetDatabase.SaveAssets();
        }

        public static void Build(bool fast)
        {
            Setup();
            // `fast` is for trying things out: bigger files, much shorter build.
            UnityEditor.WebGL.UserBuildSettings.codeOptimization =
                fast ? UnityEditor.WebGL.WasmCodeOptimization.BuildTimes : UnityEditor.WebGL.WasmCodeOptimization.RuntimeSpeed;
            // A test build says what went wrong and where; the real one is small and quick instead.
            PlayerSettings.WebGL.debugSymbolMode = fast ? WebGLDebugSymbolMode.Embedded : WebGLDebugSymbolMode.Off;
            if (fast) PlayerSettings.WebGL.exceptionSupport = WebGLExceptionSupport.FullWithStacktrace;
            string output = Path.GetFullPath(Path.Combine(Application.dataPath, "..", Output));
            string temp = Path.GetFullPath(Path.Combine(Application.dataPath, "../Temp/WebBuild"));
            if (Directory.Exists(temp)) Directory.Delete(temp, true);

            var report = BuildPipeline.BuildPlayer(new BuildPlayerOptions
            {
                scenes = new[] { SceneFactory.ScenePath },
                locationPathName = temp,
                target = BuildTarget.WebGL,
                options = BuildOptions.StrictMode,
            });
            var s = report.summary;
            if (s.result != BuildResult.Succeeded) throw new Exception($"WebGL build failed: {s.result}, {s.totalErrors} errors.");
            Publish(Path.Combine(temp, "Build"), output);
            Debug.Log($"Client built into {output} in {s.totalTime:mm\\:ss}.");
        }

        // The previous build is only replaced once the new one exists.
        static void Publish(string build, string output)
        {
            if (Directory.Exists(output)) Directory.Delete(output, true);
            Directory.CreateDirectory(output);
            long bytes = 0;
            foreach (var file in Directory.GetFiles(build))
            {
                File.Copy(file, Path.Combine(output, Path.GetFileName(file)));
                bytes += new FileInfo(file).Length;
            }
            string Url(string part)
            {
                string name = Directory.GetFiles(output).Select(Path.GetFileName).Single(f => f.Contains(part));
                return "/unity/" + (name.EndsWith(".br") ? name.Substring(0, name.Length - 3) : name);
            }
            // Read by public/shell/boot.js.
            File.WriteAllText(Path.Combine(output, "build.json"), JsonUtility.ToJson(new Manifest
            {
                loader = Url(".loader.js"),
                data = Url(".data"),
                framework = Url(".framework.js"),
                code = Url(".wasm"),
                version = DateTime.UtcNow.ToString("yyyyMMddHHmm"),
                bytes = bytes,
            }, true));
        }

        [Serializable]
        class Manifest { public string loader, data, framework, code, version; public long bytes; }
    }
}

// -executeMethod needs a type it can name without a namespace.
public static class BuildClient
{
    public static void Run() => Game.EditorTools.ClientBuilder.Build(false);
    public static void Fast() => Game.EditorTools.ClientBuilder.Build(true);
    public static void Setup() => Game.EditorTools.ClientBuilder.Setup();
}
