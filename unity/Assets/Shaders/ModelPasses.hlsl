#ifndef GAME_MODEL_PASSES_INCLUDED
#define GAME_MODEL_PASSES_INCLUDED

#include "GameCommon.hlsl"

TEXTURE2D(_BaseMap); SAMPLER(sampler_BaseMap);
TEXTURE2D(_EmissionMap); SAMPLER(sampler_EmissionMap);

CBUFFER_START(UnityPerMaterial)
    float4 _BaseMap_ST;
    half4 _BaseColor;
    half4 _Flash;
    half4 _Rim;
    half4 _Edge;
    half _EmissionStrength;
    half _Sway;
CBUFFER_END

struct Attributes
{
    float4 positionOS : POSITION;
    float3 normalOS : NORMAL;
    float2 uv : TEXCOORD0;
    half4 color : COLOR; // alpha 0 on the edge of a playing card; white where a mesh has none
    UNITY_VERTEX_INPUT_INSTANCE_ID
};

struct Varyings
{
    float4 positionCS : SV_POSITION;
    float2 uv : TEXCOORD0;
    float3 positionWS : TEXCOORD1;
    half3 normalWS : TEXCOORD2;
    half edge : TEXCOORD4;
};

// Wind for foliage: the higher above its root, the further a vertex leans.
float3 Sway(float3 positionWS)
{
    float3 root = TransformObjectToWorld(float3(0, 0, 0));
    float h = max(0, positionWS.y - root.y);
    float t = _Time.y * 1.3 + root.x * 0.17 + root.z * 0.13;
    float bend = (sin(t) + 0.5 * sin(t * 2.3 + positionWS.x)) * _Sway * h * h * 0.01;
    positionWS.x += bend;
    positionWS.z += bend * 0.6;
    return positionWS;
}

Varyings ForwardVert(Attributes v)
{
    UNITY_SETUP_INSTANCE_ID(v);
    Varyings o;
    o.positionWS = Sway(TransformObjectToWorld(v.positionOS.xyz));
    o.positionCS = TransformWorldToHClip(o.positionWS);
    o.normalWS = TransformObjectToWorldNormal(v.normalOS);
    o.uv = v.uv;
    o.edge = 1.0h - v.color.a;
    return o;
}

half4 ForwardFrag(Varyings i) : SV_Target
{
#if _SEE_THROUGH
    GameSeeThrough(i.positionWS, i.positionCS.xy);
#endif
    half4 tex = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, i.uv) * _BaseColor;
    half3 n = normalize(i.normalWS);
    half3 color = GameLight(tex.rgb, n, i.positionWS);
    if (_Sway > 0.0h) color += GameThrough(tex.rgb, n, i.positionWS);
    half3 view = GetWorldSpaceNormalizeViewDir(i.positionWS);
    half rim = pow(1.0h - saturate(dot(n, view)), 3.0h + 2.5h * saturate(_Rim.a - 1.0h)); // (a strong one is a thin line, or it would paint the body)
    color += _Rim.rgb * rim * _Rim.a;
    color += SAMPLE_TEXTURE2D(_EmissionMap, sampler_EmissionMap, i.uv).rgb * _EmissionStrength;
    color = lerp(color, _Edge.rgb, saturate(i.edge) * _Edge.a);
    color = GameStorm(color, i.positionWS);
    color = lerp(color, _Flash.rgb, _Flash.a);
    return half4(GameFog(color, i.positionWS), tex.a);
}

float3 _LightDirection;

float4 ShadowVert(Attributes v) : SV_POSITION
{
    UNITY_SETUP_INSTANCE_ID(v);
    float3 positionWS = Sway(TransformObjectToWorld(v.positionOS.xyz));
    float3 normalWS = TransformObjectToWorldNormal(v.normalOS);
    float4 positionCS = TransformWorldToHClip(ApplyShadowBias(positionWS, normalWS, _LightDirection));
#if UNITY_REVERSED_Z
    positionCS.z = min(positionCS.z, UNITY_NEAR_CLIP_VALUE);
#else
    positionCS.z = max(positionCS.z, UNITY_NEAR_CLIP_VALUE);
#endif
    return positionCS;
}

half4 ShadowFrag() : SV_Target { return 0; }

struct DepthVaryings
{
    float4 positionCS : SV_POSITION;
    float3 positionWS : TEXCOORD0;
};

DepthVaryings DepthVert(Attributes v)
{
    UNITY_SETUP_INSTANCE_ID(v);
    DepthVaryings o;
    o.positionWS = Sway(TransformObjectToWorld(v.positionOS.xyz));
    o.positionCS = TransformWorldToHClip(o.positionWS);
    return o;
}

half4 DepthFrag(DepthVaryings i) : SV_Target
{
#if _SEE_THROUGH
    GameSeeThrough(i.positionWS, i.positionCS.xy);
#endif
    return 0;
}

#endif
