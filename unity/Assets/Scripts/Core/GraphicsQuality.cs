using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

namespace Game
{
    // Applies the quality setting to the running URP asset.
    public static class GraphicsQuality
    {
        public static void Apply(int quality, Camera camera, Light sun, FrameKeeper keeper)
        {
            if (!(GraphicsSettings.currentRenderPipeline is UniversalRenderPipelineAsset urp)) return;
            bool low = quality == GameSettings.QualityLow, high = quality == GameSettings.QualityHigh;
            bool bare = low || keeper.Step >= FrameKeeper.Bare;
            urp.renderScale = Mathf.Max(0.4f, (low ? 0.75f : 1f) * keeper.Scale); // a phone has twice the pixels, the page asks for them so that text is sharp
            urp.msaaSampleCount = bare || keeper.Step > 0 && !high ? 1 : high ? 4 : 2;
            urp.shadowDistance = high ? 110f : 65f;
            urp.shadowCascadeCount = high ? 3 : 2;
            urp.supportsHDR = !bare; // half the memory traffic; only the glow needs it
            sun.shadows = bare ? LightShadows.None : LightShadows.Soft;
            camera.GetUniversalAdditionalCameraData().renderPostProcessing = !bare;
        }
    }
}
