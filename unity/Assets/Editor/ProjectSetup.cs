using UnityEditor;
using UnityEditor.Build;
using UnityEngine;

namespace Game.EditorTools
{
    // Player, quality and WebGL settings. Everything here can be re-applied at any time.
    public static class ProjectSetup
    {
        public const string Title = "Galebreak"; // working title; also in public/index.html

        public static void Apply()
        {
            var web = NamedBuildTarget.WebGL;
            PlayerSettings.companyName = Title;
            PlayerSettings.productName = Title;
            PlayerSettings.colorSpace = ColorSpace.Linear;
            PlayerSettings.runInBackground = true; // keep the connection served while the tab is not focused
            PlayerSettings.stripEngineCode = true;
            PlayerSettings.stripUnusedMeshComponents = true;
            PlayerSettings.SetScriptingBackend(web, ScriptingImplementation.IL2CPP);
            PlayerSettings.SetManagedStrippingLevel(web, ManagedStrippingLevel.High);
            PlayerSettings.SetIl2CppCodeGeneration(web, Il2CppCodeGeneration.OptimizeSpeed);
            PlayerSettings.SetIl2CppCompilerConfiguration(web, Il2CppCompilerConfiguration.Master);

            PlayerSettings.WebGL.template = "APPLICATION:Minimal"; // public/index.html is the real page
            PlayerSettings.WebGL.compressionFormat = WebGLCompressionFormat.Brotli;
            PlayerSettings.WebGL.decompressionFallback = false; // server/http.js sends Content-Encoding: br
            PlayerSettings.WebGL.nameFilesAsHashes = true;
            PlayerSettings.WebGL.dataCaching = true;
            // One slip in a button must not stop the whole game. With wasm2023 this costs next to nothing.
            PlayerSettings.WebGL.exceptionSupport = WebGLExceptionSupport.FullWithoutStacktrace;
            PlayerSettings.WebGL.debugSymbolMode = WebGLDebugSymbolMode.Off;
            PlayerSettings.WebGL.wasm2023 = true;
            PlayerSettings.WebGL.powerPreference = WebGLPowerPreference.HighPerformance;
            PlayerSettings.WebGL.memoryGrowthMode = WebGLMemoryGrowthMode.Geometric;
            PlayerSettings.WebGL.initialMemorySize = 128;
            PlayerSettings.WebGL.maximumMemorySize = 2048;

            KeepOneQualityLevel();
            UseInputSystem();
            AssetDatabase.SaveAssets();
        }

        // Quality is changed at run time by GraphicsQuality.cs, so one level is enough.
        static void KeepOneQualityLevel()
        {
            var q = new SerializedObject(AssetDatabase.LoadAllAssetsAtPath("ProjectSettings/QualitySettings.asset")[0]);
            var levels = q.FindProperty("m_QualitySettings");
            levels.arraySize = 1;
            var level = levels.GetArrayElementAtIndex(0);
            level.FindPropertyRelative("name").stringValue = "Game";
            level.FindPropertyRelative("vSyncCount").intValue = 0;
            level.FindPropertyRelative("skinWeights").intValue = 4;
            level.FindPropertyRelative("anisotropicTextures").intValue = 0;
            level.FindPropertyRelative("customRenderPipeline").objectReferenceValue = null;
            level.FindPropertyRelative("excludedTargetPlatforms").arraySize = 0;
            q.FindProperty("m_CurrentQuality").intValue = 0;
            var defaults = q.FindProperty("m_PerPlatformDefaultQuality");
            for (int i = 0; i < defaults.arraySize; i++) defaults.GetArrayElementAtIndex(i).FindPropertyRelative("second").intValue = 0;
            q.ApplyModifiedPropertiesWithoutUndo();
        }

        static void UseInputSystem()
        {
            var s = new SerializedObject(AssetDatabase.LoadAllAssetsAtPath("ProjectSettings/ProjectSettings.asset")[0]);
            s.FindProperty("activeInputHandler").intValue = 1;
            s.ApplyModifiedPropertiesWithoutUndo();
        }
    }
}
