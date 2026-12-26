using UnityEngine;
using UnityEngine.Rendering;

namespace Game
{
    // Sun, ambient light, fog and sky, all from the palette.
    public sealed class SkyAndSun
    {
        static readonly int AmbSky = Shader.PropertyToID("_AmbSky");
        static readonly int AmbSide = Shader.PropertyToID("_AmbSide");
        static readonly int AmbGround = Shader.PropertyToID("_AmbGround");
        static readonly int SunDir = Shader.PropertyToID("_SunDir");

        readonly Light _sun;

        public SkyAndSun(Light sun, Material sky)
        {
            _sun = sun;
            _sun.color = Palette.Sun;
            _sun.intensity = 1.25f;
            _sun.shadows = LightShadows.Soft;
            _sun.shadowStrength = 0.85f;
            _sun.transform.rotation = Quaternion.Euler(42f, -38f, 0f);

            sky.SetColor("_Top", Palette.SkyTop);
            sky.SetColor("_Mid", Palette.SkyMid);
            sky.SetColor("_Horizon", Palette.SkyHorizon);
            sky.SetColor("_Haze", Palette.Haze);
            sky.SetColor("_SunColor", Palette.Sun);
            sky.SetVector(SunDir, -_sun.transform.forward);
            RenderSettings.skybox = sky;
            RenderSettings.sun = _sun;

            RenderSettings.ambientMode = AmbientMode.Trilight;
            RenderSettings.ambientSkyColor = Palette.AmbientSky;
            RenderSettings.ambientEquatorColor = Palette.AmbientSide;
            RenderSettings.ambientGroundColor = Palette.AmbientGround;
            // Vectors, not colours, reach a shader unconverted, so convert to linear here.
            Shader.SetGlobalVector(AmbSky, Palette.AmbientSky.linear);
            Shader.SetGlobalVector(AmbSide, Palette.AmbientSide.linear);
            Shader.SetGlobalVector(AmbGround, Palette.AmbientGround.linear);

            RenderSettings.fog = true;
            RenderSettings.fogMode = FogMode.Linear;
            RenderSettings.fogColor = Palette.Haze;
            SetFog(430f);
        }

        public void SetFog(float end)
        {
            RenderSettings.fogStartDistance = end * 0.22f;
            RenderSettings.fogEndDistance = end;
        }
    }
}
