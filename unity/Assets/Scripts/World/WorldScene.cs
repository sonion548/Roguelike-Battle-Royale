using System;
using Cysharp.Threading.Tasks;
using UnityEngine;

namespace Game
{
    // Everything of a generated world you can see: terrain, water and props. Used by the menu backdrop and
    // by matches.
    public sealed class WorldScene : IDisposable
    {
        readonly TerrainMeshes _terrain;
        readonly WaterPlane _water;
        readonly PropRenderer _props;
        readonly GroundShade _shade;
        readonly GrassField _grass;
        public readonly WorldData Data;
        public readonly Transform Root;

        WorldScene(WorldData data, Transform root, TerrainMeshes terrain, GameAssets assets, ModelLibrary models)
        {
            Data = data;
            Root = root;
            _terrain = terrain;
            _water = new WaterPlane(data, assets.water, root);
            _props = new PropRenderer(data, models);
            _shade = new GroundShade(data, models);
            _grass = new GrassField(data, terrain, assets.grass, root);
        }

        // Spread over several frames so a loading screen keeps moving.
        public static async UniTask<WorldScene> Load(Services s, string map, double seed, Transform parent, Action<float> progress)
        {
            progress?.Invoke(0.05f);
            await UniTask.NextFrame();
            var data = WorldData.Load(s.Bridge, map, seed);
            progress?.Invoke(0.35f);
            await UniTask.NextFrame();
            var root = new GameObject("World").transform;
            root.SetParent(parent, false);
            var terrain = new TerrainMeshes(data, s.Assets.terrain, root);
            while (terrain.BuildNext())
            {
                if (terrain.Built % 6 != 0) continue;
                progress?.Invoke(0.35f + 0.5f * terrain.Progress);
                await UniTask.NextFrame();
            }
            return new WorldScene(data, root, terrain, s.Assets, s.Models);
        }

        public float DistanceScale
        {
            get => _props.DistanceScale;
            set => _props.DistanceScale = value;
        }

        // 0 = no grass, 1 = all of it.
        public float Grass
        {
            set
            {
                _grass.Density = value;
                _grass.Range = 26f + 20f * value;
            }
        }

        public void Draw(Camera camera)
        {
            _props.Draw(camera, 60f * _props.DistanceScale);
            _grass.Tick(camera.transform.position);
        }

        public void Dispose()
        {
            _water.Dispose();
            _props.Dispose();
            _shade.Dispose();
            _grass.Dispose();
            _terrain.Dispose();
            UnityEngine.Object.Destroy(Root.gameObject);
        }
    }
}
