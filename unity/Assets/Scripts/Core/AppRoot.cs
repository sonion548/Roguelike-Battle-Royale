using UnityEngine;
using UnityEngine.UIElements;

namespace Game
{
    public sealed class AppRoot : MonoBehaviour
    {
        public GameAssets assets;
        public Camera gameCamera;
        public Light sun;
        public UIDocument document;
        PropRenderer _props;

        void Start()
        {
            var bridge = new GameBridge();
            bridge.LoadCatalog();
            var models = new ModelLibrary(assets, transform);
            new SkyAndSun(sun, assets.sky);
            var w = WorldData.Load(bridge, "island", 12345);
            var t = new TerrainMeshes(w, assets.terrain, transform);
            while (t.BuildNext()) { }
            new WaterPlane(w, assets.water, transform);
            _props = new PropRenderer(w, models);
            gameCamera.transform.position = new Vector3(0, w.HeightAt(0, 0) + 14, 0);
            gameCamera.transform.rotation = Quaternion.Euler(12, 60, 0);
            bridge.PageReady();
            Debug.Log("READY");
        }

        void LateUpdate() { _props.Draw(gameCamera, 60f); }
    }
}
