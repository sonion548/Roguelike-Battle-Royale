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

#endif
