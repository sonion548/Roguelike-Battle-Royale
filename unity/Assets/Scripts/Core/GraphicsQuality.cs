using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

namespace Game
{
    // Applies the quality setting to the running URP asset.
    public static class GraphicsQuality
    {
        public static void Apply(int quality, Camera camera, Light sun)
        {
            if (!(GraphicsSettings.currentRenderPipeline is UniversalRenderPipelineAsset urp)) return;
            bool low = quality == GameSettings.QualityLow, high = quality == GameSettings.QualityHigh;
            urp.renderScale = low ? Controls.Touch ? 0.6f : 0.75f : 1f; // a phone has twice the pixels, the page asks for them so that text is sharp
            urp.msaaSampleCount = low ? 1 : high ? 4 : 2;
            urp.shadowDistance = high ? 110f : 65f;
            urp.shadowCascadeCount = high ? 3 : 2;
            sun.shadows = low ? LightShadows.None : LightShadows.Soft;
            camera.GetUniversalAdditionalCameraData().renderPostProcessing = !low;
        }
    }
}
