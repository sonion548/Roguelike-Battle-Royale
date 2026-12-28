using UnityEngine;

namespace Game
{
    public enum Sfx
    {
        None, Swing, Shoot, Fire, Frost, Water, Shadow, Zap, Beam, Explode, Slam, Impact, Dash, Blink, Buff, Heal, Deploy,
        Revive, Block, LevelUp, Kill, Hurt, HitMark, CritMark, MonsterDie, ChestOpen, Gold, Item, Jump, Land, Step,
        StepSand, StepSnow, StepStone, Growl, WindLoop, StormLoop,
        UiMove, UiClick, UiBack, UiDeny, CardOffer, CardPick, StormWarning, Countdown, Fight, Victory, Defeat,
        CardThrow, Shuffle, Dice, Coin, Reel, Jackpot, Bust,
        Whistle, HawkCry, Bark, Snarl, Hooves, TrueForm,
        Count // always the last one: the arrays of AudioDirector are this long
    }

    // Computed stand-ins, used for every effect that has no rendered takes in Assets/Audio (see tools/audio).
    // T(wave, from Hz, to Hz, decay s, volume, noise, cutoff, delay s, attack s, vibrato Hz)
    public static class SoundBank
    {
        const Wave Sin = Wave.Sine, Tri = Wave.Triangle, Sqr = Wave.Square, Saw = Wave.Saw;

        public static AudioClip Create(Sfx s)
        {
            switch (s)
            {
                case Sfx.Swing: return R(s, T(Sin, 300, 120, .16f, .5f, .92f, .55f, 0, .03f));
                case Sfx.Shoot: return R(s, T(Sqr, 620, 140, .09f, .35f), T(Sin, 180, 60, .08f, .5f), T(Sin, 100, 100, .06f, .5f, 1, .8f));
                case Sfx.Fire: return R(s, T(Saw, 160, 60, .35f, .5f, .9f, .42f, 0, .02f), T(Sin, 120, 45, .25f, .5f));
                case Sfx.Frost: return R(s, T(Tri, 2100, 1300, .28f, .25f), T(Tri, 3150, 2400, .2f, .18f, 0, 1, .03f), T(Sin, 90, 90, .18f, .35f, 1, .9f));
                case Sfx.Water: return R(s, T(Sin, 240, 620, .16f, .4f), T(Sin, 90, 90, .28f, .5f, 1, .35f, .02f));
                case Sfx.Shadow: return R(s, T(Saw, 95, 55, .4f, .35f, .2f, .4f, 0, .04f, 7), T(Sin, 380, 130, .3f, .3f));
                case Sfx.Zap: return R(s, T(Sqr, 1500, 200, .12f, .3f, .35f), T(Saw, 760, 90, .16f, .3f, .4f, 1, .03f));
                case Sfx.Beam: return R(s, T(Saw, 420, 380, .14f, .2f, .1f, 1, 0, .02f), T(Sin, 840, 790, .14f, .2f, 0, 1, 0, .02f));
                case Sfx.Explode: return R(s, T(Sin, 130, 34, .55f, .95f), T(Sin, 90, 60, .5f, .8f, 1, .32f), T(Sin, 90, 60, .07f, .5f, 1));
                case Sfx.Slam: return R(s, T(Sin, 110, 38, .3f, .95f), T(Sin, 90, 60, .2f, .5f, 1, .3f));
                case Sfx.Impact: return R(s, T(Sin, 220, 80, .1f, .6f), T(Sin, 90, 60, .06f, .45f, 1, .7f));
                case Sfx.Dash: return R(s, T(Sin, 200, 700, .2f, .45f, .85f, .6f, 0, .04f));
                case Sfx.Blink: return R(s, T(Tri, 420, 1700, .16f, .35f), T(Tri, 1500, 500, .2f, .25f, 0, 1, .09f));
                case Sfx.Buff: return R(s, T(Tri, 392, 392, .22f, .3f), T(Tri, 587, 587, .3f, .3f, 0, 1, .07f));
                case Sfx.Heal: return R(s, T(Sin, 523, 523, .28f, .3f), T(Sin, 784, 784, .36f, .3f, 0, 1, .08f));
                case Sfx.Deploy: return R(s, T(Sqr, 170, 110, .07f, .4f, .3f), T(Sqr, 330, 300, .08f, .3f, .2f, 1, .09f));
                case Sfx.Revive: return R(s, T(Sin, 392, 392, .5f, .3f), T(Sin, 494, 494, .5f, .3f, 0, 1, .1f), T(Sin, 587, 587, .7f, .35f, 0, 1, .2f));
                case Sfx.Block: return R(s, T(Tri, 1250, 1180, .22f, .35f), T(Sqr, 830, 800, .08f, .25f));
                case Sfx.LevelUp: return R(s, T(Tri, 440, 440, .2f, .35f), T(Tri, 554, 554, .2f, .35f, 0, 1, .09f), T(Tri, 659, 659, .25f, .35f, 0, 1, .18f), T(Tri, 880, 880, .5f, .35f, 0, 1, .27f));
                case Sfx.Kill: return R(s, T(Sqr, 330, 165, .14f, .35f), T(Sin, 90, 40, .28f, .8f), T(Tri, 990, 990, .2f, .25f, 0, 1, .05f));
                case Sfx.Hurt: return R(s, T(Saw, 190, 95, .14f, .45f, .35f, .5f));
                case Sfx.HitMark: return R(s, T(Tri, 1050, 850, .045f, .4f));
                case Sfx.CritMark: return R(s, T(Tri, 1400, 1150, .06f, .45f), T(Tri, 2100, 1900, .1f, .3f, 0, 1, .035f));
                case Sfx.MonsterDie: return R(s, T(Saw, 260, 70, .28f, .35f, .3f, .4f, 0, .01f, 18));
                case Sfx.ChestOpen: return R(s, T(Saw, 85, 130, .3f, .25f, .5f, .4f, 0, .05f, 14), T(Tri, 660, 660, .3f, .3f, 0, 1, .22f), T(Tri, 990, 990, .45f, .3f, 0, 1, .32f));
                case Sfx.Gold: return R(s, T(Tri, 1320, 1320, .07f, .3f), T(Tri, 1760, 1760, .16f, .3f, 0, 1, .05f));
                case Sfx.Item: return R(s, T(Sin, 587, 587, .2f, .35f), T(Sin, 880, 880, .2f, .35f, 0, 1, .08f), T(Sin, 1175, 1175, .4f, .35f, 0, 1, .16f));
                case Sfx.Jump: return R(s, T(Sin, 170, 330, .1f, .25f));
                case Sfx.Land: return R(s, T(Sin, 120, 60, .1f, .4f), T(Sin, 90, 60, .08f, .3f, 1, .3f));
                case Sfx.StepSand: case Sfx.StepSnow: case Sfx.StepStone:
                case Sfx.Step: return R(s, T(Sin, 95, 60, .05f, .25f, .75f, .35f));
                case Sfx.CardThrow: return R(s, T(Sin, 300, 200, .05f, .4f, .9f, .9f), T(Sin, 500, 200, .1f, .25f, .9f, .6f, .02f));
                case Sfx.Shuffle: return R(s, T(Sin, 200, 200, .05f, .3f, 1, .9f), T(Sin, 200, 200, .05f, .3f, 1, .9f, .08f), T(Sin, 200, 200, .05f, .3f, 1, .9f, .16f), T(Sin, 200, 200, .08f, .4f, 1, .7f, .24f));
                case Sfx.Dice: return R(s, T(Tri, 900, 700, .03f, .4f, .3f), T(Tri, 1100, 800, .03f, .35f, .3f, 1, .07f), T(Tri, 800, 600, .03f, .25f, .3f, 1, .16f));
                case Sfx.Coin: return R(s, T(Tri, 2600, 2600, .35f, .25f), T(Tri, 3900, 3900, .25f, .15f));
                case Sfx.Reel: return R(s, T(Sqr, 240, 160, .03f, .35f, .3f), T(Tri, 1200, 1200, .06f, .2f, 0, 1, .02f));
                case Sfx.Jackpot: return R(s, T(Tri, 1320, 1320, .12f, .3f), T(Tri, 1660, 1660, .12f, .3f, 0, 1, .1f), T(Tri, 1980, 1980, .12f, .3f, 0, 1, .2f), T(Tri, 2640, 2640, .6f, .3f, 0, 1, .3f));
                case Sfx.Bust: return R(s, T(Saw, 220, 90, .4f, .35f, .1f, .5f), T(Saw, 160, 60, .5f, .3f, .1f, .5f, .15f));
                case Sfx.UiMove: return R(s, T(Tri, 720, 720, .03f, .16f));
                case Sfx.UiClick: return R(s, T(Tri, 520, 780, .06f, .3f));
                case Sfx.UiBack: return R(s, T(Tri, 620, 400, .07f, .26f));
                case Sfx.UiDeny: return R(s, T(Sqr, 190, 160, .1f, .3f), T(Sqr, 160, 130, .12f, .3f, 0, 1, .1f));
                case Sfx.CardOffer: return R(s, T(Sin, 660, 660, .16f, .28f), T(Sin, 990, 990, .3f, .28f, 0, 1, .1f));
                case Sfx.CardPick: return R(s, T(Tri, 494, 988, .14f, .35f), T(Tri, 1480, 1480, .28f, .22f, 0, 1, .09f));
                case Sfx.StormWarning: return R(s, T(Saw, 110, 165, .8f, .35f, .15f, .4f, 0, .25f, 5), T(Saw, 111.5f, 166.5f, .8f, .3f, 0, 1, 0, .25f));
                case Sfx.Countdown: return R(s, T(Tri, 440, 440, .13f, .45f));
                case Sfx.Fight: return R(s, T(Tri, 880, 880, .4f, .45f), T(Sin, 110, 55, .4f, .7f));
                case Sfx.Victory: return R(s, T(Tri, 392, 392, .3f, .35f), T(Tri, 494, 494, .3f, .35f, 0, 1, .16f), T(Tri, 587, 587, .3f, .35f, 0, 1, .32f), T(Tri, 784, 784, 1.1f, .45f, 0, 1, .48f, .003f, 5), T(Sin, 196, 196, 1.2f, .4f, 0, 1, .48f));
                case Sfx.Defeat: return R(s, T(Tri, 330, 311, .5f, .35f), T(Tri, 247, 220, .9f, .4f, 0, 1, .32f));
                case Sfx.Whistle: return R(s, T(Sin, 1500, 2300, .3f, .5f, 0, 1, 0, .02f), T(Sin, 2300, 1700, .3f, .5f, 0, 1, .25f));
                case Sfx.HawkCry: return R(s, T(Saw, 2600, 1700, .4f, .3f, .2f, .6f, 0, .02f, 30));
                case Sfx.Bark: return R(s, T(Saw, 420, 220, .1f, .5f, .4f, .5f));
                case Sfx.Snarl: return R(s, T(Saw, 160, 80, .25f, .5f, .5f, .4f, 0, .02f, 22));
                case Sfx.Hooves: return R(s, T(Sin, 90, 50, .1f, .6f, .5f, .3f), T(Sin, 90, 50, .1f, .6f, .5f, .3f, .15f), T(Sin, 90, 50, .1f, .6f, .5f, .3f, .32f));
                case Sfx.TrueForm: return R(s, T(Saw, 60, 140, .9f, .5f, .4f, .4f, 0, .1f, 12));
                case Sfx.Growl: return R(s, T(Saw, 90, 55, .4f, .4f, .4f, .3f, 0, .05f, 14));
                default: return null; // the wind loops have no stand-in
            }
        }

        static AudioClip R(Sfx s, params Tone[] layers) => Synth.Render(s.ToString(), layers);

        static Tone T(Wave w, float from, float to, float decay, float volume, float noise = 0f, float cutoff = 1f, float delay = 0f, float attack = .003f, float vibrato = 0f)
        {
            return new Tone(w, from, to, decay, volume, noise, cutoff, delay, attack, vibrato);
        }
    }
}
