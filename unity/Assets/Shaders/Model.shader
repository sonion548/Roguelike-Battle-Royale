// Characters, monsters and props: palette colour, painted light, emission, hit flash, wind.
Shader "Game/Model"
{
    Properties
    {
        [MainTexture] _BaseMap("Palette", 2D) = "white" {}
        [MainColor] _BaseColor("Tint", Color) = (1, 1, 1, 1)
        _EmissionMap("Emission palette", 2D) = "black" {}
        _EmissionStrength("Emission strength", Range(0, 4)) = 1.4
        _Flash("Flash (rgb, amount)", Color) = (1, 1, 1, 0)
        _Rim("Rim (rgb, amount)", Color) = (1, 0.92, 0.78, 0.18)
        _Edge("Edge of a playing card (rgb, amount)", Color) = (1, 1, 1, 0)
        _Sway("Wind sway", Range(0, 2)) = 0
        [Enum(UnityEngine.Rendering.BlendMode)] _SrcBlend("Source blend", Float) = 1
        [Enum(UnityEngine.Rendering.BlendMode)] _DstBlend("Destination blend", Float) = 0
        [Toggle] _ZWrite("Depth write", Float) = 1
    }
    SubShader
    {
        Tags { "RenderType" = "Opaque" "RenderPipeline" = "UniversalPipeline" "Queue" = "Geometry" }

        Pass
        {
            Name "Forward"
            Tags { "LightMode" = "UniversalForward" }
            Blend [_SrcBlend] [_DstBlend]
            ZWrite [_ZWrite]
            HLSLPROGRAM
            #pragma vertex ForwardVert
            #pragma fragment ForwardFrag
            #pragma multi_compile_fragment _ _SEE_THROUGH // only what can be near the camera: it costs early depth tests
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE
            #pragma multi_compile_fragment _ _SHADOWS_SOFT
            #pragma multi_compile_fog
            #pragma multi_compile_instancing
            #include "ModelPasses.hlsl"
            ENDHLSL
        }

        Pass
        {
            Name "ShadowCaster"
            Tags { "LightMode" = "ShadowCaster" }
            ColorMask 0
            HLSLPROGRAM
            #pragma vertex ShadowVert
            #pragma fragment ShadowFrag
            #pragma multi_compile_instancing
            #include "ModelPasses.hlsl"
            ENDHLSL
        }

        Pass
        {
            Name "DepthOnly"
            Tags { "LightMode" = "DepthOnly" }
            ColorMask R
            HLSLPROGRAM
            #pragma vertex DepthVert
            #pragma fragment DepthFrag
            #pragma multi_compile_fragment _ _SEE_THROUGH
            #pragma multi_compile_instancing
            #include "ModelPasses.hlsl"
            ENDHLSL
        }
    }
}
