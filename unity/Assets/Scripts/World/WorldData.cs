using System;
using UnityEngine;

namespace Game
{
    [Serializable] public class PropTypeInfo { public string type; public string model; }
    [Serializable] public class PoiInfo { public string name; public string kind; public float x; public float z; public float r; }

    [Serializable]
    public class WorldMeta
    {
        public string mapId;
        public double seed;
        public double checksum;
        public PropTypeInfo[] props = Array.Empty<PropTypeInfo>();
        public PoiInfo[] pois = Array.Empty<PoiInfo>();
    }

    // The generated world as plain arrays, copied once out of shared/worldgen.js.
    public sealed class WorldData
    {
        public readonly int N;            // height samples per side
        public readonly float Size, Cell, Half, StormRadius, WaterLevel;
        public readonly float[] Heights;
        public readonly byte[] Biomes;
        public readonly float[] Props, Chests, Camps;
        public readonly int PropCount, ChestCount, CampCount;
        public readonly WorldMeta Meta;

        WorldData(float[] info)
        {
            N = (int)info[WorldInfo.N];
            Size = info[WorldInfo.SizeM];
            Cell = info[WorldInfo.Cell];
            Half = info[WorldInfo.Half];
            StormRadius = info[WorldInfo.StormR];
            WaterLevel = info[WorldInfo.Water];
            PropCount = (int)info[WorldInfo.Props];
            ChestCount = (int)info[WorldInfo.Chests];
            CampCount = (int)info[WorldInfo.Camps];
            Heights = new float[N * N];
            Biomes = new byte[N * N];
            Props = new float[PropCount * PropRow.Stride];
            Chests = new float[ChestCount * ChestRow.Stride];
            Camps = new float[CampCount * CampRow.Stride];
            Native.GB_CopyHeights(Heights, Heights.Length);
            Native.GB_CopyBiomes(Biomes, Biomes.Length);
            Native.GB_CopyProps(Props, Props.Length);
            Native.GB_CopyChests(Chests, Chests.Length);
            Native.GB_CopyCamps(Camps, Camps.Length);
            Meta = JsonUtility.FromJson<WorldMeta>(Native.GB_WorldMeta());
        }

        public static WorldData Load(GameBridge bridge, string map, double seed)
        {
            bridge.LoadWorld(map, seed);
            var info = new float[WorldInfo.Size];
            Native.GB_WorldInfo(info, info.Length);
            return new WorldData(info);
        }

        // Same triangulation as heightAt() in worldgen.js, for bulk use in C# without crossing the bridge.
        public float HeightAt(float x, float z)
        {
            float fx = Mathf.Clamp((x + Half) / Cell, 0f, N - 1.0001f);
            float fz = Mathf.Clamp((z + Half) / Cell, 0f, N - 1.0001f);
            int i = (int)fx, j = (int)fz;
            float u = fx - i, v = fz - j;
            int k = j * N + i;
            if (u + v <= 1f)
            {
                float a = Heights[k];
                return a + (Heights[k + 1] - a) * u + (Heights[k + N] - a) * v;
            }
            float d = Heights[k + N + 1];
            return d + (Heights[k + N] - d) * (1f - u) + (Heights[k + 1] - d) * (1f - v);
        }

        public int BiomeAt(float x, float z)
        {
            int i = Mathf.Clamp(Mathf.RoundToInt((x + Half) / Cell), 0, N - 1);
            int j = Mathf.Clamp(Mathf.RoundToInt((z + Half) / Cell), 0, N - 1);
            return Biomes[j * N + i];
        }

        // Name of the point of interest at a position, or null.
        public string PlaceAt(float x, float z)
        {
            foreach (var p in Meta.pois)
            {
                float dx = p.x - x, dz = p.z - z;
                if (dx * dx + dz * dz < p.r * p.r) return p.name;
            }
            return null;
        }
    }
}
