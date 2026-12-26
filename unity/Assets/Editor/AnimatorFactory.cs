using System.Collections.Generic;
using UnityEditor;
using UnityEditor.Animations;
using UnityEngine;

namespace Game.EditorTools
{
    // One controller per model: a state per clip, named like the clip. Rig.cs cross-fades between them by
    // name, so there are no transitions. The second layer plays attacks on the upper body only.
    public static class AnimatorFactory
    {
        static readonly string[] UpperClips = { "Attack1", "Attack2", "Cast", "Hit", "Reload", "Slam" };

        public static RuntimeAnimatorController Build(string id, string modelPath, GameObject model, out bool upper)
        {
            var clips = Clips(modelPath);
            upper = false;
            if (clips.Count == 0)
            {
                Debug.LogWarning($"{modelPath} has no animation clips.");
                return null;
            }
            string path = $"{Generated.Folder("Animators")}/{id}.controller";
            var controller = AssetDatabase.LoadAssetAtPath<AnimatorController>(path);
            if (!controller) controller = AnimatorController.CreateAnimatorControllerAtPath(path);
            Clear(controller);
            controller.AddParameter(new AnimatorControllerParameter { name = "MoveSpeed", type = AnimatorControllerParameterType.Float, defaultFloat = 1f });
            controller.AddParameter(new AnimatorControllerParameter { name = "ReloadSpeed", type = AnimatorControllerParameterType.Float, defaultFloat = 1f });

            var machine = controller.layers[0].stateMachine;
            foreach (var clip in clips)
            {
                var state = AddState(machine, clip);
                if (clip.name == "Idle") machine.defaultState = state;
                if (clip.name != "Run" && clip.name != "Downed") continue; // follow the ground speed
                state.speedParameterActive = true;
                state.speedParameter = "MoveSpeed";
            }

            var spine = Rig.FindDeep(model.transform, "Spine");
            if (spine)
            {
                AddUpperLayer(controller, clips, Mask(id, model.transform, spine));
                upper = true;
            }
            EditorUtility.SetDirty(controller);
            return controller;
        }

        static List<AnimationClip> Clips(string path)
        {
            var list = new List<AnimationClip>();
            foreach (var o in AssetDatabase.LoadAllAssetsAtPath(path))
                if (o is AnimationClip c && !c.name.StartsWith("__preview")) list.Add(c);
            list.Sort((a, b) => string.CompareOrdinal(a.name, b.name));
            return list;
        }

        static void Clear(AnimatorController c)
        {
            while (c.layers.Length > 1) c.RemoveLayer(1);
            while (c.parameters.Length > 0) c.RemoveParameter(0);
            var machine = c.layers[0].stateMachine;
            foreach (var s in machine.states) machine.RemoveState(s.state);
        }

        static AnimatorState AddState(AnimatorStateMachine machine, AnimationClip clip)
        {
            var state = machine.AddState(clip.name);
            state.motion = clip;
            state.writeDefaultValues = true;
            return state;
        }

        static void AddUpperLayer(AnimatorController c, List<AnimationClip> clips, AvatarMask mask)
        {
            c.AddLayer("Upper");
            var layers = c.layers;
            layers[1].avatarMask = mask;
            layers[1].blendingMode = AnimatorLayerBlendingMode.Override;
            layers[1].defaultWeight = 0f;
            c.layers = layers;
            var machine = c.layers[1].stateMachine;
            machine.defaultState = machine.AddState("Empty");
            foreach (var clip in clips)
            {
                if (System.Array.IndexOf(UpperClips, clip.name) < 0) continue;
                var state = AddState(machine, clip);
                if (clip.name != "Reload") continue; // as long as the shuffle takes
                state.speedParameterActive = true;
                state.speedParameter = "ReloadSpeed";
            }
        }

        static AvatarMask Mask(string id, Transform root, Transform spine)
        {
            string path = $"{Generated.Folder("Animators")}/{id}.mask";
            var mask = AssetDatabase.LoadAssetAtPath<AvatarMask>(path);
            if (!mask)
            {
                mask = new AvatarMask();
                AssetDatabase.CreateAsset(mask, path);
            }
            mask.transformCount = 0;
            mask.AddTransformPath(root, true);
            string active = AnimationUtility.CalculateTransformPath(spine, root);
            for (int i = 0; i < mask.transformCount; i++)
            {
                string p = mask.GetTransformPath(i);
                mask.SetTransformActive(i, p == active || p.StartsWith(active + "/"));
            }
            EditorUtility.SetDirty(mask);
            return mask;
        }
    }
}
