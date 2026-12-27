using System.Collections.Generic;
using UnityEngine;

namespace Game
{
    public enum FxShape { Burst, Swing, Muzzle, Cone, Line, Lightning, Trail, Aura, Pillar, Dust, Reap, Telegraph, Strip, Wedge, Glint, Opening, Reach, Dome, BloodTrail, Clank, Cards, SoundOnly }

    // What the burst is made of.
    public enum Element { Plain, Fire, Frost, Water, Shadow, Shock, Poison, Earth }

    // How one effect id looks and sounds.
    public readonly struct FxDef
    {
        public readonly FxShape Shape;
        public readonly Element Element;
        public readonly Color Color;
        public readonly Sfx Sound;
        public readonly float Shake; // at the centre; falls off with distance

        public FxDef(FxShape shape, Color color, Sfx sound, float shake = 0f, Element element = Element.Plain)
        {
            Shape = shape;
            Color = color;
            Sound = sound;
            Shake = shake;
            Element = element;
        }
    }

    // Effect ids (FX_IDS in shared/data/ids.js) to looks. An id that is not listed gets a neutral burst, so
    // new server effects are visible before anyone edits this table.
    public static class FxTable
    {
        static readonly FxDef Default = new FxDef(FxShape.Burst, Palette.Bone, Sfx.Impact, 0.1f);

        static readonly Dictionary<string, FxDef> Table = new Dictionary<string, FxDef>
        {
            { "swing", new FxDef(FxShape.Swing, Palette.Steel, Sfx.Swing) },
            { "slam", new FxDef(FxShape.Burst, Palette.Dust, Sfx.Slam, 0.35f, Element.Earth) },
            { "shoot", new FxDef(FxShape.Muzzle, Palette.Shock, Sfx.Shoot) },
            { "cone_fire", new FxDef(FxShape.Cone, Palette.Fire, Sfx.Fire, 0f, Element.Fire) },
            { "cone", new FxDef(FxShape.Cone, Palette.Steel, Sfx.Swing) },
            { "explode", new FxDef(FxShape.Burst, Palette.Fire, Sfx.Explode, 0.45f, Element.Fire) },
            { "fire_burst", new FxDef(FxShape.Burst, Palette.Fire, Sfx.Fire, 0.25f, Element.Fire) },
            { "frost_burst", new FxDef(FxShape.Burst, Palette.Frost, Sfx.Frost, 0.15f, Element.Frost) },
            { "water_burst", new FxDef(FxShape.Burst, Palette.Water, Sfx.Water, 0.15f, Element.Water) },
            { "shadow_burst", new FxDef(FxShape.Burst, Palette.Shadow, Sfx.Shadow, 0.15f, Element.Shadow) },
            { "shock_burst", new FxDef(FxShape.Burst, Palette.Shock, Sfx.Zap, 0.2f, Element.Shock) },
            { "poison_burst", new FxDef(FxShape.Burst, Palette.Poison, Sfx.Water, 0.1f, Element.Poison) },
            { "chain", new FxDef(FxShape.Lightning, Palette.Shock, Sfx.Zap) },
            { "beam", new FxDef(FxShape.Line, Palette.Tide, Sfx.Beam) },
            { "beam_fire", new FxDef(FxShape.Line, Palette.Fire, Sfx.Beam) },
            { "tracer", new FxDef(FxShape.Line, Palette.Shock, Sfx.Shoot) },
            { "dash", new FxDef(FxShape.Trail, Palette.Bone, Sfx.Dash) },
            { "blink", new FxDef(FxShape.Trail, Palette.Shadow, Sfx.Blink) },
            { "leap", new FxDef(FxShape.Dust, Palette.Dust, Sfx.Dash) },
            { "land", new FxDef(FxShape.Burst, Palette.Dust, Sfx.Slam, 0.3f, Element.Earth) },
            { "buff", new FxDef(FxShape.Aura, Palette.Gold, Sfx.Buff) },
            { "barrier", new FxDef(FxShape.Aura, Palette.Barrier, Sfx.Buff) },
            { "heal", new FxDef(FxShape.Aura, Palette.Leaf, Sfx.Heal) },
            { "stealth", new FxDef(FxShape.Dust, Palette.Shadow, Sfx.Shadow) },
            { "deploy", new FxDef(FxShape.Dust, Palette.Dust, Sfx.Deploy) },
            { "trap", new FxDef(FxShape.Burst, Palette.Ember, Sfx.Explode, 0.3f, Element.Fire) },
            { "pull", new FxDef(FxShape.Line, Palette.Shadow, Sfx.Swing) },
            { "revive", new FxDef(FxShape.Pillar, Palette.Leaf, Sfx.Revive) },
            { "block", new FxDef(FxShape.Aura, Palette.Steel, Sfx.Block) },
            { "levelup", new FxDef(FxShape.Pillar, Palette.Gold, Sfx.LevelUp) },
            { "cull", new FxDef(FxShape.Reap, Palette.Blood, Sfx.Kill, 0.2f) },
            { "execute", new FxDef(FxShape.Reap, Palette.Blood, Sfx.Kill, 0.2f) },
            { "telegraph", new FxDef(FxShape.Telegraph, Palette.Blood, Sfx.None) },
            { "telegraph_line", new FxDef(FxShape.Strip, Palette.Blood, Sfx.None) },
            { "telegraph_cone", new FxDef(FxShape.Wedge, Palette.Blood, Sfx.None) },
            { "warn", new FxDef(FxShape.Glint, Palette.Blood, Sfx.Growl) },
            { "interrupt", new FxDef(FxShape.Clank, Palette.Blood, Sfx.Block) },
            { "chest_open", new FxDef(FxShape.Opening, Palette.Gold, Sfx.Deploy) },
            { "frost_ring", new FxDef(FxShape.Reach, Palette.Frost, Sfx.None) },
            { "freeze_shots", new FxDef(FxShape.Dome, Palette.Frost, Sfx.Frost, 0.1f) },
            { "blood", new FxDef(FxShape.BloodTrail, Palette.Blood, Sfx.None) },
            { "flare", new FxDef(FxShape.Burst, Palette.Fire, Sfx.Fire, 0f, Element.Fire) },
            { "clank", new FxDef(FxShape.Clank, Palette.Steel, Sfx.Block) },
            { "monster_slam", new FxDef(FxShape.Burst, Palette.Dust, Sfx.Slam, 0.35f, Element.Earth) },
            { "monster_die", new FxDef(FxShape.Burst, Palette.Leaf, Sfx.MonsterDie, 0f, Element.Poison) },
            { "beast_true", new FxDef(FxShape.Burst, Palette.Gold, Sfx.TrueForm, 0.25f, Element.Fire) },
            { "beast_call", new FxDef(FxShape.SoundOnly, Palette.Bone, Sfx.Whistle) },
            { "hawk_cry", new FxDef(FxShape.SoundOnly, Palette.Bone, Sfx.HawkCry) },
            { "stampede", new FxDef(FxShape.SoundOnly, Palette.Dust, Sfx.Hooves) },
            // Blackjack
            { "shuffle", new FxDef(FxShape.Cards, Palette.Bone, Sfx.Shuffle) },
            { "deal", new FxDef(FxShape.SoundOnly, Palette.Bone, Sfx.CardThrow) },
            { "hand", new FxDef(FxShape.Aura, Palette.Gold, Sfx.CardPick) },
            { "joker", new FxDef(FxShape.Burst, Palette.Shadow, Sfx.Shadow, 0.2f, Element.Shadow) },
            { "finale", new FxDef(FxShape.Burst, Palette.Gold, Sfx.Explode, 0.45f, Element.Fire) },
            { "twentyone", new FxDef(FxShape.Burst, Palette.Gold, Sfx.Jackpot, 0.45f, Element.Shock) },
            { "dice", new FxDef(FxShape.Burst, Palette.Bone, Sfx.Dice, 0.2f) },
            { "dice_small", new FxDef(FxShape.Burst, Palette.Bone, Sfx.Dice) },
            { "jackpot", new FxDef(FxShape.Pillar, Palette.Gold, Sfx.Jackpot, 0.3f) },
            { "coin", new FxDef(FxShape.Glint, Palette.Gold, Sfx.Coin) },
            { "trick", new FxDef(FxShape.Cards, Palette.Shadow, Sfx.Blink) },
            { "reel", new FxDef(FxShape.Glint, Palette.Gold, Sfx.Reel) },
            { "count", new FxDef(FxShape.Glint, Palette.Bone, Sfx.CardThrow) },
            { "stand", new FxDef(FxShape.Burst, Palette.Gold, Sfx.Slam, 0.4f) },
            { "bust", new FxDef(FxShape.Burst, Palette.Dust, Sfx.Bust, 0.1f, Element.Earth) },
            { "drop_land", new FxDef(FxShape.Dust, Palette.Dust, Sfx.Slam, 0.3f) },
        };

        public static IEnumerable<string> Ids => Table.Keys;
        public static FxDef Get(string id) => Table.TryGetValue(id, out var d) ? d : Default;
    }
}
