// Vertex-coloured ground. Biome colours are computed in World/TerrainBuilder.cs.
Shader "Game/Terrain"
{
    Properties
    {
        _Detail("Brush strokes", Range(0, 0.4)) = 0.16
        _Facet("Flat facets, like the props", Range(0, 1)) = 0.55
    }
    SubShader
    {
        Tags { "RenderType" = "Opaque" "RenderPipeline" = "UniversalPipeline" "Queue" = "Geometry+10" }

        HLSLINCLUDE
        #include "GameCommon.hlsl"
        CBUFFER_START(UnityPerMaterial)
            half _Detail;
            half _Facet;
        CBUFFER_END
        ENDHLSL

        Pass
        {
            Name "Forward"
            Tags { "LightMode" = "UniversalForward" }
            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE
            #pragma multi_compile_fragment _ _SHADOWS_SOFT
            #pragma multi_compile_fog

            struct Attributes
            {
                float4 positionOS : POSITION;
                float3 normalOS : NORMAL;
                half4 color : COLOR;
            };

            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                float3 positionWS : TEXCOORD0;
                half3 normalWS : TEXCOORD1;
                half fog : TEXCOORD2;
                half4 color : COLOR;
            };

            Varyings vert(Attributes v)
            {
                Varyings o;
                o.positionWS = TransformObjectToWorld(v.positionOS.xyz);
                o.positionCS = TransformWorldToHClip(o.positionWS);
                o.normalWS = TransformObjectToWorldNormal(v.normalOS);
                o.color = half4(GameToLinear(v.color.rgb), 1);
                o.fog = ComputeFogFactor(o.positionCS.z);
                return o;
            }

            half4 frag(Varyings i) : SV_Target
            {
                half3 flatN = normalize(cross(ddy(i.positionWS), ddx(i.positionWS)));
                flatN *= sign(flatN.y);
                half3 n = normalize(lerp(normalize(i.normalWS), flatN, _Facet));
                float2 p = i.positionWS.xz;
                // Broad patches of older and younger ground, then short strokes that follow the slope.
                half patches = GameNoise(p * 0.055 + 3.1) * 0.65 + GameNoise(p * 0.17 + 9.0) * 0.35;
                float2 along = float2(dot(p, i.normalWS.xz) * 3.0 + p.x, p.y);
                half strokes = GameNoise(float2(along.x * 0.8, along.y * 2.1)) * 0.6 + GameNoise(along * 4.3) * 0.4 - 0.5;
                half3 albedo = i.color.rgb * (1.0h + strokes * _Detail);
                albedo *= lerp(half3(0.8h, 0.86h, 0.84h), half3(1.16h, 1.1h, 0.96h), smoothstep(0.25h, 0.75h, patches));
                half3 color = GameLight(albedo * GameGroundLight(p), n, i.positionWS);
                color = GameStorm(color, i.positionWS);
                return half4(GameFog(color, i.positionWS, i.fog), 1);
            }
            ENDHLSL
        }

        Pass
        {
            Name "DepthOnly"
            Tags { "LightMode" = "DepthOnly" }
            ColorMask R
            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            float4 vert(float4 positionOS : POSITION) : SV_POSITION { return TransformObjectToHClip(positionOS.xyz); }
            half4 frag() : SV_Target { return 0; }
            ENDHLSL
        }
    }
}
