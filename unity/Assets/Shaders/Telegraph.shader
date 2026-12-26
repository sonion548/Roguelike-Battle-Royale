// Where a monster is about to strike. The outline is the exact hit area; the fill reaches it at the moment of the
// blow. UV = metres from the middle of the area (circle, wedge) or from its start (strip): x to the right, y ahead.
Shader "Game/Telegraph"
{
    Properties
    {
        _Color("Colour", Color) = (0.9, 0.28, 0.3, 1)
        _Shape("0 circle, 1 strip with round ends, 2 wedge", Float) = 0
        _Reach("Radius or length", Float) = 4
        _Width("Half width of a strip, half angle of a wedge", Float) = 1
        _Fill("Progress", Range(0, 1)) = 0.5
        _Alpha("Opacity", Range(0, 1)) = 1
    }
    SubShader
    {
        Tags { "RenderType" = "Transparent" "RenderPipeline" = "UniversalPipeline" "Queue" = "Transparent-4" }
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
                float _Shape;
                float _Reach;
                float _Width;
                float _Fill;
                half _Alpha;
            CBUFFER_END

            struct Attributes { float4 positionOS : POSITION; float2 uv : TEXCOORD0; };
            struct Varyings { float4 positionCS : SV_POSITION; float2 uv : TEXCOORD0; };

            Varyings vert(Attributes v)
            {
                Varyings o;
                o.positionCS = TransformObjectToHClip(v.positionOS.xyz);
                o.uv = v.uv;
                return o;
            }

            half4 frag(Varyings i) : SV_Target
            {
                float2 p = i.uv;
                float r = length(p);
                float inside = _Reach - r; // metres to the edge, negative outside
                float along = r;           // metres the blow travels to get here
                if (_Shape > 1.5)
                {
                    float s, c;
                    sincos(_Width, s, c);
                    inside = min(inside, p.y * s - abs(p.x) * c);
                }
                else if (_Shape > 0.5)
                {
                    float2 q = float2(p.x, p.y - clamp(p.y, 0.0, _Reach));
                    inside = _Width - length(q);
                    along = max(0.0, p.y);
                }
                clip(inside);
                float soft = fwidth(inside) + 0.01;
                half edge = 1.0 - smoothstep(0.14, 0.14 + soft, inside);
                half dark = (1.0 - smoothstep(0.24, 0.24 + soft, inside)) * (1.0 - edge); // reads on sand and snow alike
                float front = _Fill * _Reach;
                half filled = 1.0 - smoothstep(front - soft, front, along);
                // Arrowheads run the way the blow goes; a circle is struck from above and has diagonal hatching.
                float pattern = _Shape < 0.5 ? (p.x + p.y) * 0.9 : (along + abs(p.x) * (_Shape > 1.5 ? 0.0 : 0.8)) * 0.7;
                half stripe = smoothstep(0.42, 0.5, abs(frac(pattern) - 0.5) * 2.0 * 0.98);
                half lead = smoothstep(0.5, 0.0, abs(along - front)) * step(_Fill, 0.99);
                half body = lerp(0.16, 0.5, filled) + stripe * lerp(0.08, 0.26, filled) + lead * 0.4;
                half3 color = lerp(_Color.rgb, half3(1.0, 0.93, 0.8), edge * 0.35 + lead * 0.35);
                color = lerp(color, half3(0.1, 0.03, 0.03), dark * 0.6);
                return half4(color * 1.15, saturate(max(body + dark * 0.35, edge * 0.95)) * _Alpha);
            }
            ENDHLSL
        }
    }
}
