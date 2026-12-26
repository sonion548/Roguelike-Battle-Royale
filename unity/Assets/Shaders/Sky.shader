// Gradient sky with a low sun and drifting brush-stroke clouds.
Shader "Game/Sky"
{
    Properties
    {
        _Top("Top", Color) = (0.24, 0.53, 0.69, 1)
        _Mid("Middle", Color) = (0.45, 0.75, 0.82, 1)
        _Horizon("Horizon", Color) = (0.96, 0.85, 0.69, 1)
        _Haze("Below horizon", Color) = (0.75, 0.83, 0.8, 1)
        _Cloud("Cloud", Color) = (1, 0.97, 0.9, 1)
        _SunColor("Sun", Color) = (1, 0.9, 0.7, 1)
        _SunDir("Direction to sun", Vector) = (0.4, 0.6, 0.3, 0)
    }
    SubShader
    {
        Tags { "Queue" = "Background" "RenderType" = "Background" "PreviewType" = "Skybox" "RenderPipeline" = "UniversalPipeline" }
        Cull Off
        ZWrite Off
        Pass
        {
            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "GameCommon.hlsl"

            CBUFFER_START(UnityPerMaterial)
                half4 _Top;
                half4 _Mid;
                half4 _Horizon;
                half4 _Haze;
                half4 _Cloud;
                half4 _SunColor;
                float4 _SunDir;
            CBUFFER_END

            struct Varyings { float4 positionCS : SV_POSITION; float3 dir : TEXCOORD0; };

            Varyings vert(float4 positionOS : POSITION)
            {
                Varyings o;
                o.positionCS = TransformObjectToHClip(positionOS.xyz);
                o.dir = positionOS.xyz;
                return o;
            }

            half4 frag(Varyings i) : SV_Target
            {
                float3 d = normalize(i.dir);
                half up = saturate(d.y);
                // Three stops: straight from sand to blue would be grey in between.
                half3 color = lerp(_Horizon.rgb, _Mid.rgb, smoothstep(0.0, 0.16, up));
                color = lerp(color, _Top.rgb, smoothstep(0.1, 0.75, up));
                color = lerp(color, _Haze.rgb, smoothstep(0.03, -0.04, d.y));

                half s = saturate(dot(d, normalize(_SunDir.xyz)));
                color += _SunColor.rgb * (pow(s, 6.0) * 0.18 + smoothstep(0.9975, 0.9988, s));

                color += GameSunRays(d);

                float2 p = d.xz / max(0.08, d.y * 0.7 + 0.12) * 2.2 + _Time.y * 0.008; // the 0.7 keeps clouds overhead from swelling
                half n = GameNoise(p) * 0.55 + GameNoise(p * 2.7 + 4.1) * 0.3 + GameNoise(p * 6.1) * 0.15;
                // Two flat tones with crisp borders, like the facets of the ground.
                half edge = clamp(fwidth(n) * 1.2, 0.003, 0.03);
                half c = smoothstep(0.57 - edge, 0.57 + edge, n) * smoothstep(0.03, 0.16, d.y);
                half lit = smoothstep(0.63 - edge * 1.5, 0.63 + edge * 1.5, n + s * 0.06);
                color = lerp(color, lerp(_Mid.rgb * 0.55 + _Cloud.rgb * 0.42, _Cloud.rgb, lit), c * 0.9);
                return half4(color, 1);
            }
            ENDHLSL
        }
    }
}
