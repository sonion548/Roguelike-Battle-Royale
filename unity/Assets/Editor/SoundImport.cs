using System;
using System.Linq;
using UnityEditor;
using UnityEngine;

namespace Game.EditorTools
{
    // Import settings for Assets/Audio/<Sfx>_<take>.ogg, which tools/audio/render.sh writes.
    public sealed class SoundImport : AssetPostprocessor
    {
        const string Folder = "Assets/Audio/";

        public override uint GetVersion() => 1;

        void OnPreprocessAudio()
        {
            if (!assetPath.StartsWith(Folder)) return;
            var a = (AudioImporter)assetImporter;
            bool loop = assetPath.Contains("Loop_");
            a.forceToMono = true;
            a.ambisonic = false;
            a.loadInBackground = false;
            var s = a.defaultSampleSettings;
            s.loadType = AudioClipLoadType.DecompressOnLoad;
            s.preloadAudioData = true;
            // AAC adds a short silence at both ends, which is a gap in a loop but nothing in a one-shot.
            s.compressionFormat = loop ? AudioCompressionFormat.ADPCM : AudioCompressionFormat.AAC;
            s.quality = 0.5f;
            s.sampleRateSetting = AudioSampleRateSetting.OverrideSampleRate;
            s.sampleRateOverride = loop ? 22050u : 44100u;
            a.defaultSampleSettings = s;
        }

        public static SoundEntry[] Collect()
        {
            var sets = AssetDatabase.FindAssets("t:AudioClip", new[] { "Assets/Audio" })
                .Select(AssetDatabase.GUIDToAssetPath)
                .OrderBy(p => p, StringComparer.Ordinal)
                .Select(AssetDatabase.LoadAssetAtPath<AudioClip>)
                .GroupBy(c => c.name.Substring(0, c.name.LastIndexOf('_')));
            return sets.Select(g =>
            {
                if (!Enum.TryParse(g.Key, out Sfx _)) throw new Exception($"Assets/Audio has takes of '{g.Key}', which is not in the Sfx enum.");
                return new SoundEntry { sfx = g.Key, takes = g.ToArray() };
            }).ToArray();
        }
    }
}
