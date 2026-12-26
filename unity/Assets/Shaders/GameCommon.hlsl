#ifndef GAME_COMMON_INCLUDED
#define GAME_COMMON_INCLUDED

#include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
#include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"

// Set once per match by World/SkyAndSun.cs. Kept global so instanced props, characters and terrain
// always share the same ambient light.
half4 _AmbSky;
half4 _AmbSide;
half4 _AmbGround;
float4 _StormCircle; // xy = centre (x, z), z = radius, w = strength 0..1
half4 _StormTint;

TEXTURE2D(_GroundShade); SAMPLER(sampler_GroundShade); // World/GroundShade.cs
float _GroundShadeSize; // 0 = there is none

float4 _ViewTarget;  // xyz = chest of the player on screen, w = 1 during a match

// Dissolves what stands between the lens and the player on screen, and what touches the lens.
void GameSeeThrough(float3 positionWS, float2 pixel)
{
    float3 offset = positionWS - _WorldSpaceCameraPos;
    float3 view = _ViewTarget.xyz - _WorldSpaceCameraPos;
    float len = max(length(view), 0.01);
    float along = dot(offset, view / len);
    float aside = length(offset - view / len * along);
    half keep = 1.0 - 0.85 * (1.0 - smoothstep(0.75, 1.3, aside)) * (1.0 - smoothstep(len - 1.7, len - 1.2, along));
    keep = min(keep, smoothstep(0.8, 2.0, length(offset)));
    float dither = frac(52.9829189 * frac(dot(floor(pixel), float2(0.06711056, 0.00583715))));
    clip(_ViewTarget.w > 0.5 ? keep - dither : 1.0);
}

half3 GameAmbient(half3 n)
{
    half3 c = lerp(_AmbSide.rgb, _AmbSky.rgb, saturate(n.y));
    return lerp(c, _AmbGround.rgb, saturate(-n.y));
}

// Soft two-step daylight: bright side, narrow turn, cool shade.
half3 GameLight(half3 albedo, half3 n, float3 positionWS)
{
    Light sun = GetMainLight(TransformWorldToShadowCoord(positionWS));
    half ndl = dot(n, sun.direction);
    half lit = smoothstep(-0.08h, 0.45h, ndl) * sun.shadowAttenuation;
    return albedo * (GameAmbient(n) + sun.color * lit);
}

// Everything outside the safe circle is washed with the storm colour.
half3 GameStorm(half3 color, float3 positionWS)
{
    float d = distance(positionWS.xz, _StormCircle.xy) - _StormCircle.z;
    half k = saturate(d * 0.08) * _StormCircle.w;
    half grey = dot(color, half3(0.3h, 0.59h, 0.11h));
    return lerp(color, grey * _StormTint.rgb * 1.6h, k * 0.65h);
}

// Vertex colours arrive as they were picked (sRGB); light is added up in linear space.
half3 GameToLinear(half3 c)
{
    return c * (c * (c * 0.305306011h + 0.682171111h) + 0.012522878h);
}

// How much daylight reaches the ground here: less at the foot of trees, rocks and tents.
half GameGroundLight(float2 xz)
{
    half shade = SAMPLE_TEXTURE2D_LOD(_GroundShade, sampler_GroundShade, xz / max(_GroundShadeSize, 1.0) + 0.5, 0).r;
    return _GroundShadeSize > 0.0 ? 1.0h - shade : 1.0h;
}

// Leaves and blades glow when the sun stands behind them.
half3 GameThrough(half3 albedo, half3 n, float3 positionWS)
{
    Light sun = GetMainLight(TransformWorldToShadowCoord(positionWS));
    half3 view = GetWorldSpaceNormalizeViewDir(positionWS);
    half behind = saturate(dot(view, -normalize(sun.direction + n * 0.35h)));
    half leaf = saturate((albedo.g - max(albedo.r * 0.8h, albedo.b)) * 12.0h); // not the trunk
    return albedo * half3(1.1h, 1.25h, 0.55h) * sun.color * (behind * behind * leaf * lerp(0.35h, 1.0h, sun.shadowAttenuation) * 1.1h);
}

float GameHash(float2 p)
{
    p = frac(p * float2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return frac(p.x * p.y);
}

float GameNoise(float2 p)
{
    float2 i = floor(p);
    float2 f = frac(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = GameHash(i);
    float b = GameHash(i + float2(1, 0));
    float c = GameHash(i + float2(0, 1));
    float d = GameHash(i + float2(1, 1));
    return lerp(lerp(a, b, f.x), lerp(c, d, f.x), f.y);
}

// Warm haze around the sun, broken into slow shafts. Only the sky and the far haze show it, never a fight close by.
half3 GameSunRays(float3 dir)
{
    float3 sun = _MainLightPosition.xyz;
    half s = saturate(dot(dir, sun));
    if (s < 0.4h) return 0;
    float3 u = normalize(cross(sun, float3(0, 1, 0)));
    float2 a = normalize(float2(dot(dir, u), dot(dir, cross(u, sun))) + 1e-5);
    half shafts = GameNoise(a * 5.0 + _Time.y * 0.03 + 7.0) * 0.65h + GameNoise(a * 13.0 - _Time.y * 0.05 + 3.0) * 0.35h;
    half fade = smoothstep(0.4h, 0.95h, s);
    return _MainLightColor.rgb * fade * (0.04h + 0.17h * smoothstep(0.42h, 0.75h, shafts) * (1.0h - 0.5h * smoothstep(0.96h, 0.995h, s)));
}

// Distance haze, thicker over low ground, lit by the sun. Clear within 30 m so that nobody hides in it.
half3 GameFog(half3 color, float3 positionWS)
{
    float3 ray = positionWS - _WorldSpaceCameraPos;
    float far = length(ray);
    const float H = 6.0;
    float a = max(_WorldSpaceCameraPos.y, 0.0) / H, b = max(positionWS.y, 0.0) / H;
    float density = abs(b - a) > 0.02 ? (exp(-a) - exp(-b)) / (b - a) : exp(-a);
    half mist = min(1.0 - exp(-density * max(far - 30.0, 0.0) * 0.011), 0.5);
    half haze = 1.0 - saturate(far * unity_FogParams.z + unity_FogParams.w); // linear, see World/SkyAndSun.cs. Unity's own MixFog does nothing here
    haze *= sqrt(haze);
    half k = 1.0h - (1.0h - haze) * (1.0h - mist);
    return lerp(color, unity_FogColor.rgb + GameSunRays(ray / far), k);
}

#endif
