// The closing storm: an open cylinder of rushing streaks, brightest where it meets the ground.
Shader "Game/StormWall"
{
    Properties
    {
        _Color("Body", Color) = (0.42, 0.24, 0.66, 1)
        _Glow("Glow", Color) = (0.9, 0.55, 1, 1)
        _Height("Height", Float) = 160
    }
    SubShader
    {
        Tags { "RenderType" = "Transparent" "RenderPipeline" = "UniversalPipeline" "Queue" = "Transparent+20" }
        Pass
        {
            Name "Forward"
            Tags { "LightMode" = "UniversalForward" }
            Blend SrcAlpha OneMinusSrcAlpha
            ZWrite Off
            Cull Off
            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "GameCommon.hlsl"

            CBUFFER_START(UnityPerMaterial)
                half4 _Color;
                half4 _Glow;
                float _Height;
            CBUFFER_END

            struct Attributes { float4 positionOS : POSITION; float2 uv : TEXCOORD0; };
            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                float3 positionWS : TEXCOORD0;
                float2 uv : TEXCOORD1; // x = metres along the wall, y = 0..1 height
            };

            Varyings vert(Attributes v)
            {
                Varyings o;
                o.positionWS = TransformObjectToWorld(v.positionOS.xyz);
                o.positionCS = TransformWorldToHClip(o.positionWS);
                float circumference = 6.2831853 * length(TransformObjectToWorldDir(float3(1, 0, 0), false));
                o.uv = float2(v.uv.x * circumference, v.uv.y);
                return o;
            }

            half4 frag(Varyings i) : SV_Target
            {
                float t = _Time.y;
                float y = i.uv.y * _Height;
                float2 flow = float2(i.uv.x * 0.05 + t * 0.5, y * 0.03 - t * 0.35);
                float n = GameNoise(flow) * 0.6 + GameNoise(flow * float2(3.1, 2.2) + 7.3) * 0.4;
                float streak = smoothstep(0.62, 0.9, GameNoise(float2(i.uv.x * 0.6 + t * 3.0, y * 0.08 + n * 2.0)));
                float2 toEye = GetCameraPositionWS().xz - i.positionWS.xz;
                float near = saturate(length(toEye) / 14.0); // thin out right in front of the lens
                half base = exp(-y * 0.05);
                half3 color = lerp(_Color.rgb, _Glow.rgb, saturate(n * 0.5 + streak * 0.6 + base * 0.5));
                half alpha = (0.30 + 0.35 * n + 0.35 * base + 0.25 * streak) * saturate(1.3 - i.uv.y * 1.3);
                // Far away it is weather on the horizon: thinner, lower and hazed, so it does not fill half the sky.
                half far = saturate((length(toEye) - 70.0) / 330.0);
                alpha *= lerp(1.0, 0.55 * saturate(1.6 - i.uv.y * 3.2), far);
                // A small circle gets a low wall, or there would be no sky left.
                alpha *= saturate(1.5 - y / max(18.0, _StormCircle.z * 0.5));
                color = lerp(color, unity_FogColor.rgb, far * 0.4);
                return half4(color, saturate(alpha) * lerp(0.35, 1.0, near));
            }
            ENDHLSL
        }
    }
}
