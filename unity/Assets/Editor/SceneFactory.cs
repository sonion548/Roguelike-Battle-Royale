using System.Linq;
using Effekseer;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;
using UnityEngine.UIElements;

namespace Game.EditorTools
{
    // Materials, the GameAssets list and the one scene.
    public static class SceneFactory
    {
        public const string ScenePath = Generated.Root + "/Main.unity";
        static readonly string[] Styles = { "Base", "Menu", "Hud", "Touch" };

        public static GameAssets Assets(ModelEntry[] models)
        {
            var a = Generated.Asset<GameAssets>(Generated.Root + "/GameAssets.asset");
            a.models = models;
            a.sounds = SoundImport.Collect();
            a.effects = Effects();
            a.terrain = Generated.Material("Terrain", "Game/Terrain");
            a.grass = Generated.Material("Grass", "Game/Grass");
            a.water = Generated.Material("Water", "Game/Water");
            a.storm = Generated.Material("Storm", "Game/StormWall");
            a.storm.SetColor("_Color", Palette.Storm);
            a.storm.SetColor("_Glow", Palette.StormGlow);
            a.sky = Generated.Material("Sky", "Game/Sky");
            a.zone = Generated.Material("Zone", "Game/Zone");
            a.telegraph = Generated.Material("Telegraph", "Game/Telegraph");
            a.telegraph.SetColor("_Color", Palette.Blood);
            a.debris = Generated.Material("Debris", "Game/Debris");
            a.debris.enableInstancing = true;
            a.fxAdditive = Generated.Material("FxAdditive", "Game/Fx");
            a.fxAdditive.SetFloat("_DstBlend", (float)BlendMode.One);
            a.fxBlend = Generated.Material("FxBlend", "Game/Fx");
            a.fxBlend.SetFloat("_DstBlend", (float)BlendMode.OneMinusSrcAlpha);
            a.fxBlend.SetFloat("_Shape", 4f);
            a.fxBlend.SetFloat("_Boost", 1f);
            a.placeholder = Generated.Material("Placeholder", "Game/Model");
            a.placeholder.enableInstancing = true;
            a.panel = Panel();
            a.styles = new StyleSheet[Styles.Length];
            for (int i = 0; i < Styles.Length; i++) a.styles[i] = Generated.Require<StyleSheet>($"Assets/UI/{Styles[i]}.uss");
            EditorUtility.SetDirty(a);
            return a;
        }

        // Effekseer's importer has turned every project file in Assets/Effects into an asset next to it.
        static EffekseerEffectAsset[] Effects()
        {
            var effects = AssetDatabase.FindAssets("t:EffekseerEffectAsset", new[] { "Assets/Effects" })
                .Select(AssetDatabase.GUIDToAssetPath).Select(AssetDatabase.LoadAssetAtPath<EffekseerEffectAsset>).ToArray();
            foreach (var e in effects)
                if (!FxTable.Ids.Contains(e.name)) throw new System.Exception($"Assets/Effects/{e.name} is not named after an effect id in FxTable.");
            Debug.Log($"Authored effects: {string.Join(", ", effects.Select(e => e.name))}");
            return effects;
        }

        static PanelSettings Panel()
        {
            var p = Generated.Asset<PanelSettings>(Generated.Root + "/Panel.asset");
            p.themeStyleSheet = Generated.Require<ThemeStyleSheet>("Assets/UI/Theme.tss");
            p.scaleMode = PanelScaleMode.ScaleWithScreenSize;
            p.referenceResolution = new Vector2Int(1920, 1080);
            p.screenMatchMode = PanelScreenMatchMode.MatchWidthOrHeight;
            p.match = 0.6f;
            EditorUtility.SetDirty(p);
            return p;
        }

        public static void BuildScene(GameAssets assets, VolumeProfile post)
        {
            var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);

            var cameraObject = new GameObject("Camera") { tag = "MainCamera" };
            var camera = cameraObject.AddComponent<Camera>();
            camera.nearClipPlane = 0.15f;
            camera.farClipPlane = 900f;
            camera.allowHDR = true;
            cameraObject.AddComponent<AudioListener>();
            var extra = cameraObject.AddComponent<UniversalAdditionalCameraData>();
            extra.renderPostProcessing = true;
            extra.renderShadows = true;

            var sunObject = new GameObject("Sun");
            var sun = sunObject.AddComponent<Light>();
            sun.type = LightType.Directional;

            var volume = new GameObject("Post").AddComponent<Volume>();
            volume.isGlobal = true;
            volume.sharedProfile = post;

            var ui = new GameObject("UI").AddComponent<UIDocument>();
            ui.panelSettings = assets.panel;

            var root = new GameObject("App").AddComponent<AppRoot>();
            root.assets = assets;
            root.gameCamera = camera;
            root.sun = sun;
            root.document = ui;

            EditorSceneManager.SaveScene(scene, ScenePath);
            EditorBuildSettings.scenes = new[] { new EditorBuildSettingsScene(ScenePath, true) };
        }
    }
}
