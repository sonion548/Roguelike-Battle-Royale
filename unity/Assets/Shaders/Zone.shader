// Ground areas: abilities, telegraphs, camp rims. UV.x = angle 0..1, UV.y = distance from the centre 0..1.
Shader "Game/Zone"
{
    Properties
    {
        _Color("Colour", Color) = (1, 0.5, 0.2, 1)
        _Fill("Telegraph progress", Range(0, 1)) = 1
        _Body("Body opacity", Range(0, 1)) = 0.35
        _Swirl("Swirl speed", Float) = 0.3
    }
    SubShader
    {
        Tags { "RenderType" = "Transparent" "RenderPipeline" = "UniversalPipeline" "Queue" = "Transparent-5" }
        Pass
        {
            Name "Forward"
            Tags { "LightMode" = "UniversalForward" }
            Blend SrcAlpha OneMinusSrcAlpha
            ZWrite Off
            Cull Off
            Offset -2, -2
            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "GameCommon.hlsl"

            CBUFFER_START(UnityPerMaterial)
                half4 _Color;
                half _Fill;
                half _Body;
                float _Swirl;
            CBUFFER_END

            struct Attributes { float4 positionOS : POSITION; float2 uv : TEXCOORD0; };
            struct Varyings { float4 positionCS : SV_POSITION; float2 uv : TEXCOORD0; float3 positionWS : TEXCOORD1; };

            Varyings vert(Attributes v)
            {
                Varyings o;
                o.positionWS = TransformObjectToWorld(v.positionOS.xyz);
                o.positionCS = TransformWorldToHClip(o.positionWS);
                o.uv = v.uv;
                return o;
            }

            half4 frag(Varyings i) : SV_Target
            {
                float r = i.uv.y;
                half rim = smoothstep(0.9, 0.97, r) * smoothstep(1.0, 0.985, r);
                float a = i.uv.x * 6.2831853 + r * 3.0 - _Time.y * _Swirl * 4.0;
                half swirl = GameNoise(float2(cos(a), sin(a)) * (2.0 + r * 3.0) + _Time.y * _Swirl);
                half body = _Body * (0.45 + 0.55 * swirl) * step(r, _Fill);
                half front = smoothstep(_Fill - 0.06, _Fill, r) * step(r, _Fill) * step(_Fill, 0.995);
                half alpha = saturate(rim + body + front * 0.5);
                return half4(_Color.rgb * (1.0 + rim * 0.7), alpha * _Color.a);
            }
            ENDHLSL
        }
    }
}
