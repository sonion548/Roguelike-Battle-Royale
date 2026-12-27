// Unlit particles, trails, beams and rings. The shape comes from the UVs, so no textures are needed.
Shader "Game/Fx"
{
    Properties
    {
        _Shape("0 soft dot, 1 ring, 2 streak, 3 solid, 4 torn puff, 5 shell, 6 ground mark, 7 blade, 8 flames, 9 cartoon puff, 10 burning ground", Float) = 0
        _Color("Tint", Color) = (1, 1, 1, 1)
        _Boost("Brightness", Range(0, 6)) = 1.5
        [Enum(UnityEngine.Rendering.BlendMode)] _DstBlend("Destination blend (One = additive)", Float) = 1
    }
    SubShader
    {
        Tags { "RenderType" = "Transparent" "RenderPipeline" = "UniversalPipeline" "Queue" = "Transparent+30" "IgnoreProjector" = "True" }
        Pass
        {
            Name "Forward"
            Tags { "LightMode" = "UniversalForward" }
            Blend SrcAlpha [_DstBlend]
            ZWrite Off
            Cull Off
            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "GameCommon.hlsl"

            CBUFFER_START(UnityPerMaterial)
                float _Shape;
                half4 _Color;
                half _Boost;
            CBUFFER_END

            struct Attributes { float4 positionOS : POSITION; float3 normalOS : NORMAL; half4 color : COLOR; float2 uv : TEXCOORD0; };
            struct Varyings { float4 positionCS : SV_POSITION; half4 color : COLOR; float2 uv : TEXCOORD0; float3 positionWS : TEXCOORD1; half3 normalWS : TEXCOORD2; };

            Varyings vert(Attributes v)
            {
                Varyings o;
                o.positionWS = TransformObjectToWorld(v.positionOS.xyz);
                o.positionCS = TransformWorldToHClip(o.positionWS);
                o.normalWS = TransformObjectToWorldNormal(v.normalOS);
                o.color = v.color * _Color;
                o.uv = v.uv;
                return o;
            }

            half4 frag(Varyings i) : SV_Target
            {
                float2 q = i.uv * 2.0 - 1.0;
                float r = length(q);
                half a = 1;
                if (_Shape < 0.5) a = pow(saturate(1.0 - r), 1.6);
                else if (_Shape < 1.5) a = (smoothstep(0.8, 0.94, r) + 0.35 * r * r * r) * smoothstep(1.0, 0.96, r); // a crisp front with a thin veil behind it
                else if (_Shape < 2.5) a = pow(saturate(1.0 - abs(q.y)), 1.4);
                else if (_Shape < 3.5) a = 1;
                else if (_Shape < 4.5)
                {
                    // Eaten away from the rim as the particle fades, so smoke and flames tear apart.
                    float2 w = i.positionWS.xz * 1.7 + i.positionWS.y * 1.3;
                    half n = GameNoise(w + i.uv * 3.0) * 0.6 + GameNoise(w * 2.3 - i.uv * 5.0) * 0.4;
                    half body = saturate(1.0 - r) * 1.5 + n - 0.55;
                    a = smoothstep(0.55 - 0.5 * i.color.a, 0.95 - 0.4 * i.color.a, body) * saturate((1.0 - r) * 4.0);
                }
                else if (_Shape < 5.5)
                {
                    half facing = abs(dot(normalize(i.normalWS), GetWorldSpaceNormalizeViewDir(i.positionWS)));
                    a = 0.25 + 0.75 * facing * facing;
                }
                else if (_Shape > 9.5)
                {
                    // Ground on fire: clear at both sides and at the front, torn in between.
                    float side = min(i.uv.x, 1.0 - i.uv.x) * i.uv.y * 2.0, front = 1.0 - i.uv.y;
                    half n = GameNoise(i.positionWS.xz * 2.2) * 0.6 + GameNoise(i.positionWS.xz * 5.3) * 0.4;
                    half rim = max(smoothstep(0.085 + 0.05 * n, 0.065 + 0.05 * n, side), smoothstep(0.07 + 0.07 * n, 0.05 + 0.07 * n, front)) * smoothstep(0.05, 0.2, i.uv.y);
                    half hot = smoothstep(0.35, 0.65, n + 0.35 * i.uv.y - 0.15);
                    half3 rgb = lerp(half3(0.16, 0.03, 0.02), half3(0.52, 0.09, 0.01), hot);
                    rgb = lerp(rgb, half3(1.0, 0.56, 0.04), rim);
                    return half4(rgb * _Boost, saturate(i.color.a * 2.0) * max(rim, smoothstep(0.0, 0.3, i.uv.y) * 0.72));
                }
                else if (_Shape > 8.5)
                {
                    // A cartoon puff: five round lumps in one, each with a light top and a dark foot in hard steps, and a frayed edge.
                    float2 seed = float2(unity_ObjectToWorld._m03, unity_ObjectToWorld._m23);
                    half best = -1, lit = 0;
                    for (int k = 0; k < 5; k++)
                    {
                        float turn = k * 1.257 + seed.x * 3.0 + seed.y;
                        float2 c = k == 0 ? float2(0, 0.1) : float2(cos(turn) * 0.46, sin(turn) * 0.26 - 0.08);
                        float2 d = (q - c) / (k == 0 ? 0.6 : 0.44 + 0.07 * sin(k * 5.1 + seed.y * 7.0));
                        half in_ = 1.0 - length(d);
                        if (in_ > best) { best = in_; lit = d.y * 0.2 - d.x * 0.08 + q.y * 1.1; }
                    }
                    half fray = GameNoise(i.uv * 9.0 + seed * 3.0) * 0.6 + GameNoise(i.uv * 19.0 - seed) * 0.4;
                    half gone = best - fray * (0.26 + 0.7 * (1.0 - i.color.a));
                    half step1 = smoothstep(-0.35, 0.15, lit + (fray - 0.5) * 0.3), step2 = smoothstep(0.30, 0.75, lit + (fray - 0.5) * 0.3);
                    half3 rgb = i.color.rgb * _Boost * (0.52 + 0.30 * step1 + 0.50 * step2);
                    return half4(rgb, smoothstep(0.0, 0.05, gone) * saturate(i.color.a * 4.0) * 0.96);
                }
                else if (_Shape > 7.5)
                {
                    // Three tongues of fire on one plate, the middle one highest, in three hard steps from red to nearly white.
                    float seed = unity_ObjectToWorld._m03 * 5.0 + unity_ObjectToWorld._m23 * 3.0;
                    float y = i.uv.y, x = q.x + (GameNoise(float2(y * 3.0 + i.color.a * 4.0, seed)) - 0.5) * 0.45 * y;
                    half best = 0;
                    for (int k = -1; k <= 1; k++)
                    {
                        float high = (k == 0 ? 0.98 : 0.62) - 0.16 * frac(seed * 1.7 + k * 0.37), up = y / high;
                        float wide = 0.5 * sqrt(saturate(1.0 - up)) * saturate(0.55 + up * 2.0);
                        best = max(best, wide > 0.01 ? (1.0 - abs(x - k * (0.42 + 0.12 * up)) / wide) * saturate((1.0 - up) * 2.5) : 0);
                    }
                    half3 rgb = lerp(half3(0.86, 0.14, 0.03), half3(1.0, 0.42, 0.04), smoothstep(0.24, 0.30, best));
                    rgb = lerp(rgb, half3(1.0, 0.62, 0.05), smoothstep(0.66, 0.72, best));
                    rgb = lerp(half3(0.45, 0.07, 0.01), rgb, smoothstep(0.05, 0.42, y)); // dark feet, so that one flame stands out from the next
                    return half4(rgb * _Boost, smoothstep(0.02, 0.08, best - (GameNoise(float2(x * 6.0, seed)) * 0.5 + 0.1) * saturate(1.0 - y * 5.0)) * smoothstep(0.0, 0.1, y) * saturate(i.color.a * 3.0));
                }
                else if (_Shape > 6.5)
                {
                    // A cut: a hard white front where the blade is, its colour behind it, torn towards the inside and gone at the start.
                    float along = i.uv.x, across = i.uv.y;
                    half torn = GameNoise(float2(along * 9.0, across * 2.0));
                    half front = smoothstep(0.80, 0.88, across);
                    half body = smoothstep(0.05 + 0.35 * torn, 0.9, across) * 0.75;
                    half fade = i.color.a * smoothstep(0.0, 0.25, along);
                    half3 rgb = lerp(i.color.rgb * _Boost, half3(1.6, 1.6, 1.6), front);
                    return half4(rgb, fade * max(body, front));
                }
                else
                {
                    // Scorched, frozen or soaked ground with a ragged edge and darker rays.
                    half n = GameNoise(i.positionWS.xz * 1.6) * 0.6 + GameNoise(i.positionWS.xz * 4.7) * 0.4;
                    half rays = GameNoise(float2(atan2(q.y, q.x) * 3.2, r * 1.5));
                    a = smoothstep(0.05, 0.45, 1.0 - r - n * 0.35 + rays * 0.22 - 0.05) * (0.7 + 0.3 * n);
                }
                return half4(i.color.rgb * _Boost, i.color.a * a);
            }
            ENDHLSL
        }
    }
}
