using System;
using Effekseer;
using UnityEngine;
using UnityEngine.UIElements;

namespace Game
{
    // One imported model. Filled in by Editor/ModelCatalogBuilder.cs.
    [Serializable]
    public class ModelEntry
    {
        public string group;      // characters, monsters, props, chests, deploy, items
        public string id;         // file name without extension
        public GameObject prefab; // for anything that is a GameObject in the scene
        public Mesh mesh;         // flattened mesh, for instanced props
        public Material material;
        public bool animated;
        public bool upperLayer;   // the controller has the upper-body layer
    }

    // The takes of one sound effect, from Assets/Audio/<Sfx>_<n>.ogg.
    [Serializable]
    public class SoundEntry
    {
        public string sfx;
        public AudioClip[] takes;
    }

    // Everything the game references by hand-off from the Editor scripts. The scene points at one of these.
    public sealed class GameAssets : ScriptableObject
    {
        public ModelEntry[] models = Array.Empty<ModelEntry>();

        public SoundEntry[] sounds = Array.Empty<SoundEntry>();

        // Named after the effect ids they replace; see Fx/AuthoredEffects.cs.
        public EffekseerEffectAsset[] effects = Array.Empty<EffekseerEffectAsset>();

        public Material terrain;
        public Material grass;
        public Material water;
        public Material storm;
        public Material sky;
        public Material fxAdditive;
        public Material fxBlend;
        public Material zone;
        public Material telegraph;
        public Material debris;
        public Material placeholder;

        public PanelSettings panel;
        public StyleSheet[] styles = Array.Empty<StyleSheet>();
    }
}
