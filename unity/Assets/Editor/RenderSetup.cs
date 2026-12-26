using System.Linq;
using Effekseer;
using UnityEditor;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

namespace Game.EditorTools
{
    // URP asset, renderer and the post-processing profile.
    public static class RenderSetup
    {
        const string PostData = "Packages/com.unity.render-pipelines.universal/Runtime/Data/PostProcessData.asset";

        public static void Apply()
        {
            string folder = Generated.Folder("Rendering");
            var renderer = Generated.Asset<UniversalRendererData>($"{folder}/Renderer.asset");
            renderer.postProcessData = Generated.Require<PostProcessData>(PostData);
            renderer.renderingMode = RenderingMode.Forward;
            renderer.shadowTransparentReceive = false;
            ResourceReloader.TryReloadAllNullIn(renderer, UniversalRenderPipelineAsset.packagePath);
            AddEffekseer(renderer);
            EditorUtility.SetDirty(renderer);

            string path = $"{folder}/URP.asset";
            var urp = AssetDatabase.LoadAssetAtPath<UniversalRenderPipelineAsset>(path);
            if (!urp)
            {
                urp = UniversalRenderPipelineAsset.Create(renderer);
                AssetDatabase.CreateAsset(urp, path);
            }
            urp.supportsHDR = true;
            urp.msaaSampleCount = 4;
            urp.shadowDistance = 90f;
            urp.shadowCascadeCount = 2;
            urp.cascade2Split = 0.22f;
            urp.shadowDepthBias = 1.2f;
            urp.shadowNormalBias = 0.6f;
            urp.supportsCameraDepthTexture = false;
            urp.supportsCameraOpaqueTexture = false;
            urp.useSRPBatcher = true;
            urp.colorGradingMode = ColorGradingMode.LowDynamicRange;

            // These have no public setter.
            var s = new SerializedObject(urp);
            s.FindProperty("m_MainLightShadowmapResolution").intValue = 2048;
            s.FindProperty("m_SoftShadowsSupported").boolValue = true;
            s.FindProperty("m_AdditionalLightsRenderingMode").intValue = (int)LightRenderingMode.Disabled;
            s.FindProperty("m_SupportsLightCookies").boolValue = false;
            s.FindProperty("m_ReflectionProbeBlending").boolValue = false;
            s.FindProperty("m_ReflectionProbeBoxProjection").boolValue = false;
            s.ApplyModifiedPropertiesWithoutUndo();
            EditorUtility.SetDirty(urp);
            GraphicsSettings.defaultRenderPipeline = urp;
        }

        static void AddEffekseer(UniversalRendererData renderer)
        {
            if (!renderer.rendererFeatures.Any(f => f is EffekseerURPRenderPassFeature))
            {
                var feature = ScriptableObject.CreateInstance<EffekseerURPRenderPassFeature>();
                feature.name = "Effekseer";
                AssetDatabase.AddObjectToAsset(feature, renderer);
                renderer.rendererFeatures.Add(feature);
            }
            // Read at run time through Resources. WebAssembly here has one thread, and distortion or depth would
            // each need a copy of the screen.
            var s = Generated.Asset<EffekseerSettings>($"{Generated.Folder("Resources")}/EffekseerSettings.asset");
            s.threadCount = 1;
            s.effectInstances = 4000;
            s.maxSquares = 4000;
            s.soundInstances = 1;
            s.enableDistortion = s.enableDistortionMobile = false;
            s.enableDepth = s.enableDepthMobile = false;
            s.drawInSceneView = false;
            EditorUtility.SetDirty(s);
        }

        public static VolumeProfile PostProfile()
        {
            string path = $"{Generated.Folder("Rendering")}/Post.asset";
            var profile = Generated.Asset<VolumeProfile>(path);

            var tone = Effect<Tonemapping>(profile);
            tone.mode.Override(TonemappingMode.ACES);

            var bloom = Effect<Bloom>(profile);
            bloom.threshold.Override(1.1f);
            bloom.intensity.Override(0.35f);
            bloom.scatter.Override(0.6f);

            var color = Effect<ColorAdjustments>(profile);
            color.postExposure.Override(0.35f);
            color.contrast.Override(6f);
            color.saturation.Override(12f);

            var vignette = Effect<Vignette>(profile);
            vignette.color.Override(new Color(0.05f, 0.09f, 0.12f));
            vignette.intensity.Override(0.22f);
            vignette.smoothness.Override(0.5f);
            EditorUtility.SetDirty(profile);
            return profile;
        }

        static T Effect<T>(VolumeProfile profile) where T : VolumeComponent
        {
            if (profile.TryGet<T>(out var found)) return found;
            var effect = profile.Add<T>();
            effect.name = typeof(T).Name;
            AssetDatabase.AddObjectToAsset(effect, profile);
            return effect;
        }
    }
}
