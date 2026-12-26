// Tufts of World/GrassField.cs. Lit with the normal of the ground, so grass and ground are one surface.
Shader "Game/Grass"
{
    Properties
    {
        _Range("Metres from the camera (full, gone)", Vector) = (30, 46, 0, 0)
    }
    SubShader
    {
        Tags { "RenderType" = "Opaque" "RenderPipeline" = "UniversalPipeline" "Queue" = "Geometry+5" }

        Pass
        {
            Name "Forward"
            Tags { "LightMode" = "UniversalForward" }
            Cull Off
            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE
            #pragma multi_compile_fragment _ _SHADOWS_SOFT
            #pragma multi_compile_fog
            #include "GameCommon.hlsl"

            CBUFFER_START(UnityPerMaterial)
                float4 _Range;
            CBUFFER_END

            struct Attributes
            {
                float4 positionOS : POSITION;
                float3 normalOS : NORMAL;
                half4 color : COLOR;      // a = how far the vertex bends in the wind
                float3 root : TEXCOORD0;  // where the tuft stands
            };

            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                float3 positionWS : TEXCOORD0;
                half3 normalWS : TEXCOORD1;
                half fog : TEXCOORD2;
                half3 color : COLOR;
            };

            Varyings vert(Attributes v)
            {
                Varyings o;
                float3 p = v.positionOS.xyz;
                float d = distance(v.root.xz, _WorldSpaceCameraPos.xz);
                // Lies down right before the lens too: one blade would cover half of the screen there.
                p = lerp(v.root, p, (1.0 - smoothstep(_Range.x, _Range.y, d)) * smoothstep(1.0, 3.2, d));
                float gust = sin(_Time.y * 1.7 + v.root.x * 0.21 + v.root.z * 0.17) + 0.4 * sin(_Time.y * 4.3 + v.root.x * 1.3);
                p.xz += float2(0.09, 0.05) * gust * v.color.a;
                o.positionWS = p;
                o.positionCS = TransformWorldToHClip(p);
                o.normalWS = v.normalOS;
                o.color = GameToLinear(v.color.rgb) * GameGroundLight(v.root.xz);
                o.fog = ComputeFogFactor(o.positionCS.z);
                return o;
            }

            half4 frag(Varyings i) : SV_Target
            {
                half3 color = GameLight(i.color, normalize(i.normalWS), i.positionWS) + GameThrough(i.color, normalize(i.normalWS), i.positionWS) * 0.5h;
                color = GameStorm(color, i.positionWS);
                return half4(GameFog(color, i.positionWS, i.fog), 1);
            }
            ENDHLSL
        }
    }
}
