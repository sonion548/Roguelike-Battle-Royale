// Sea and lakes. Reads the terrain height map, so shallows and foam need no depth texture.
Shader "Game/Water"
{
    Properties
    {
        _HeightMap("Terrain heights (R, metres)", 2D) = "black" {}
        _Deep("Deep", Color) = (0.09, 0.34, 0.43, 1)
        _Shallow("Shallow", Color) = (0.36, 0.77, 0.72, 1)
        _Foam("Foam", Color) = (0.95, 0.98, 0.96, 1)
        _WorldSize("World size", Float) = 1024
        _Level("Water level", Float) = 0
    }
    SubShader
    {
        Tags { "RenderType" = "Transparent" "RenderPipeline" = "UniversalPipeline" "Queue" = "Transparent-20" }
        Pass
        {
            Name "Forward"
            Tags { "LightMode" = "UniversalForward" }
            Blend SrcAlpha OneMinusSrcAlpha
            ZWrite Off
            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma multi_compile_fog
            #include "GameCommon.hlsl"

            TEXTURE2D(_HeightMap); SAMPLER(sampler_HeightMap);
            CBUFFER_START(UnityPerMaterial)
                float4 _HeightMap_ST;
                half4 _Deep;
                half4 _Shallow;
                half4 _Foam;
                float _WorldSize;
                float _Level;
            CBUFFER_END

            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                float3 positionWS : TEXCOORD0;
                half fog : TEXCOORD1;
            };

            Varyings vert(float4 positionOS : POSITION)
            {
                Varyings o;
                o.positionWS = TransformObjectToWorld(positionOS.xyz);
                o.positionCS = TransformWorldToHClip(o.positionWS);
                o.fog = ComputeFogFactor(o.positionCS.z);
                return o;
            }

            half4 frag(Varyings i) : SV_Target
            {
                float2 p = i.positionWS.xz;
                float2 uv = p / _WorldSize + 0.5;
                float ground = SAMPLE_TEXTURE2D(_HeightMap, sampler_HeightMap, saturate(uv)).r;
                float depth = max(0, _Level - ground);
                float t = _Time.y;

                float2 w = float2(GameNoise(p * 0.12 + t * 0.25), GameNoise(p * 0.12 - t * 0.22 + 31.7)) - 0.5;
                half3 n = normalize(half3(w.x * 0.35, 1, w.y * 0.35));
                Light sun = GetMainLight();
                half3 view = GetWorldSpaceNormalizeViewDir(i.positionWS);

                half3 color = lerp(_Shallow.rgb, _Deep.rgb, saturate(depth * 0.18));
                color *= GameAmbient(n) + sun.color * (0.35 + 0.4 * saturate(dot(n, sun.direction)));
                half glint = pow(saturate(dot(n, normalize(sun.direction + view))), 90.0);
                color += sun.color * glint * 0.7;
                half fresnel = pow(1.0 - saturate(dot(n, view)), 4.0);
                color = lerp(color, unity_FogColor.rgb, fresnel * 0.5);

                float surf = depth + sin(t * 0.9 + GameNoise(p * 0.09) * 7.0) * 0.22;
                half foam = smoothstep(0.55, 0.28, surf) + smoothstep(0.86, 0.98, GameNoise(p * 0.22 + w * 2.5)) * 0.35;
                foam *= step(0.001, depth);
                color = lerp(color, _Foam.rgb * (GameAmbient(n) + sun.color * 0.6), saturate(foam));

                half alpha = saturate(0.55 + depth * 0.22 + foam);
                color = GameStorm(color, i.positionWS);
                return half4(GameFog(color, i.positionWS, i.fog), alpha);
            }
            ENDHLSL
        }
    }
}
