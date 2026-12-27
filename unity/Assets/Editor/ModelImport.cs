using UnityEditor;
using UnityEngine;

namespace Game.EditorTools
{
    // Import settings for the files the Blender scripts write to Assets/Models/<group>/<id>.fbx.
    public sealed class ModelImport : AssetPostprocessor
    {
        public const string Models = "Assets/Models/";

        public override uint GetVersion() => 3;

        bool IsOurs => assetPath.StartsWith(Models);
        public static bool IsAnimated(string path) => path.StartsWith(Models + "characters/") || path.StartsWith(Models + "monsters/") || path.StartsWith(Models + "beasts/");

        void OnPreprocessModel()
        {
            if (!IsOurs) return;
            var m = (ModelImporter)assetImporter;
            bool animated = IsAnimated(assetPath);
            m.globalScale = 1f;
            m.useFileScale = true;
            m.materialImportMode = ModelImporterMaterialImportMode.None;
            m.importCameras = m.importLights = m.importVisibility = m.importBlendShapes = false;
            m.importNormals = ModelImporterNormals.Import;
            m.importTangents = ModelImporterTangents.None;
            m.meshCompression = ModelImporterMeshCompression.Medium;
            m.isReadable = !animated; // props are merged into one mesh by ModelCatalogBuilder
            m.optimizeMeshPolygons = m.optimizeMeshVertices = true;
            m.preserveHierarchy = !animated;
            m.importAnimation = animated;
            m.animationType = animated ? ModelImporterAnimationType.Generic : ModelImporterAnimationType.None;
            if (!animated) return;
            m.avatarSetup = ModelImporterAvatarSetup.CreateFromThisModel;
            m.optimizeGameObjects = false; // the spine is turned by code
            m.animationCompression = ModelImporterAnimationCompression.Optimal;
            m.animationRotationError = 0.4f;
            m.animationPositionError = 0.4f;
            m.animationScaleError = 0.5f;
        }

        // Clips get their plain protocol name ("Run", not "Armature|Run") and the right loop flag.
        void OnPreprocessAnimation()
        {
            if (!IsOurs) return;
            var m = (ModelImporter)assetImporter;
            var clips = m.defaultClipAnimations;
            foreach (var c in clips)
            {
                c.name = PlainName(string.IsNullOrEmpty(c.takeName) ? c.name : c.takeName);
                c.loopTime = c.name == "Idle" || c.name == "Run" || c.name == "Fall" || c.name == "Downed" || c.name == "Victory" || c.name == "Walk" || c.name == "Sit";
                c.keepOriginalOrientation = c.keepOriginalPositionXZ = c.keepOriginalPositionY = true;
            }
            m.clipAnimations = clips;
        }

        static string PlainName(string take)
        {
            int cut = take.LastIndexOf('|');
            return cut >= 0 ? take.Substring(cut + 1) : take;
        }

        // The palette is a table of colours: no filtering, no mips, no compression.
        void OnPreprocessTexture()
        {
            if (!IsOurs) return;
            var t = (TextureImporter)assetImporter;
            t.textureType = TextureImporterType.Default;
            t.sRGBTexture = true;
            t.mipmapEnabled = false;
            t.filterMode = FilterMode.Bilinear;
            t.wrapMode = TextureWrapMode.Clamp;
            t.npotScale = TextureImporterNPOTScale.None;
            t.textureCompression = TextureImporterCompression.Uncompressed;
        }
    }
}
