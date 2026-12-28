using System;
using UnityEngine;

namespace Game
{
    // Player preferences, stored with PlayerPrefs (IndexedDB in the browser).
    public sealed class GameSettings
    {
        public const int QualityLow = 0, QualityMedium = 1, QualityHigh = 2;

        public event Action Changed;

        public float Sensitivity { get; private set; }
        public bool InvertY { get; private set; }
        public bool KeepBeast { get; private set; } // Beastcaller: the chosen beast stays the next one after a click
        public float Master { get; private set; }
        public float Effects { get; private set; }
        public float Music { get; private set; }
        public int Quality { get; private set; }
        public float Shake { get; private set; }
        public bool ReduceFlashes { get; private set; }
        public bool ShowSpeed { get; private set; }
        public bool AimAssist { get; private set; } // for touch and controllers only

        public GameSettings()
        {
            Sensitivity = PlayerPrefs.GetFloat("sensitivity", 1f);
            InvertY = PlayerPrefs.GetInt("invertY", 0) == 1;
            KeepBeast = PlayerPrefs.GetInt("keepBeast", 0) == 1;
            Master = PlayerPrefs.GetFloat("volMaster", 0.8f);
            Effects = PlayerPrefs.GetFloat("volEffects", 0.9f);
            Music = PlayerPrefs.GetFloat("volMusic", 0.5f);
            Quality = PlayerPrefs.GetInt("quality", Native.GB_Touch() != 0 ? QualityLow : QualityMedium);
            Shake = PlayerPrefs.GetFloat("shake", 0.7f);
            AimAssist = PlayerPrefs.GetInt("aimAssist", 1) == 1;
            ShowSpeed = PlayerPrefs.GetInt("showSpeed", 0) == 1;
            ReduceFlashes = PlayerPrefs.GetInt("reduceFlashes", 0) == 1;
        }

        public void SetSensitivity(float v) { Sensitivity = v; Save("sensitivity", v); }
        public void SetInvertY(bool v) { InvertY = v; Save("invertY", v); }
        public void SetKeepBeast(bool v) { KeepBeast = v; Save("keepBeast", v); }
        public void SetMaster(float v) { Master = v; Save("volMaster", v); }
        public void SetEffects(float v) { Effects = v; Save("volEffects", v); }
        public void SetMusic(float v) { Music = v; Save("volMusic", v); }
        public void SetShake(float v) { Shake = v; Save("shake", v); }
        public void SetAimAssist(bool v) { AimAssist = v; Save("aimAssist", v); }
        public void SetShowSpeed(bool v) { ShowSpeed = v; Save("showSpeed", v); }
        public void SetReduceFlashes(bool v) { ReduceFlashes = v; Save("reduceFlashes", v); }

        public void SetQuality(int v)
        {
            Quality = Mathf.Clamp(v, QualityLow, QualityHigh);
            PlayerPrefs.SetInt("quality", Quality);
            Commit();
        }

        void Save(string key, float v) { PlayerPrefs.SetFloat(key, v); Commit(); }
        void Save(string key, bool v) { PlayerPrefs.SetInt(key, v ? 1 : 0); Commit(); }

        void Commit()
        {
            PlayerPrefs.Save();
            Changed?.Invoke();
        }
    }
}
