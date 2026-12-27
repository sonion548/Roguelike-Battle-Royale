// Unlit particles, trails, beams and rings. The shape comes from the UVs, so no textures are needed.
Shader "Game/Fx"
{
    Properties
    {
        _Shape("0 soft dot, 1 ring, 2 streak, 3 solid, 4 torn puff, 5 shell, 6 ground mark, 7 blade", Float) = 0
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
