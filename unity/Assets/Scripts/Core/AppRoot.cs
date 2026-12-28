using System;
using Cysharp.Threading.Tasks;
using UnityEngine;
using UnityEngine.UIElements;

namespace Game
{
    // The only MonoBehaviour. Builds the services and moves between sign-in, menu, queue and match.
    public sealed class AppRoot : MonoBehaviour
    {
        const float MaxStep = 0.1f;

        // Wired up by Editor/SceneFactory.cs.
        public GameAssets assets;
        public Camera gameCamera;
        public Light sun;
        public UIDocument document;

        Services _s;
        UiContext _context;
        UiRoot _ui;
        SkyAndSun _sky;
        MatchRunner _run;
        Hud _hud;
        DebugView _debug;
        bool _loading, _resultShown, _resultPending, _drafting;
        float _resultIn = -1f;
        string _queuedMode = "", _shownResult = "";
        string[] _queuedLoadout;

        Session Session => _context.Session;

        void Start()
        {
            Application.targetFrameRate = -1; // the browser paces the frames
            var bridge = new GameBridge();
            var settings = new GameSettings();
            var pool = new GameObject("Pool").transform;
            _s = new Services
            {
                Assets = assets,
                Bridge = bridge,
                Events = new ServerEvents(bridge),
                Catalog = bridge.LoadCatalog(),
                Settings = settings,
                Models = new ModelLibrary(assets, pool),
                Audio = new AudioDirector(settings, assets.sounds, transform),
                Camera = gameCamera,
                Sun = sun,
            };
            _sky = new SkyAndSun(sun, assets.sky);
            settings.Changed += ApplyGraphics;
            ApplyGraphics();
            BuildUi(bridge);
            Listen(_s.Events);
            Begin();
            bridge.PageReady();
        }

        readonly FrameKeeper _keeper = new FrameKeeper();
        int _quality = -1;

        void ApplyGraphics()
        {
            if (_quality != _s.Settings.Quality) _keeper.Reset();
            _quality = _s.Settings.Quality;
            GraphicsQuality.Apply(_quality, gameCamera, sun, _keeper);
        }

        void BuildUi(GameBridge bridge)
        {
            var api = new Api(bridge);
            _ui = new UiRoot(document, assets, _s.Audio);
            _context = new UiContext
            {
                Services = _s, Api = api, Session = new Session(_s, api), Controls = new Controls(_s.Settings),
                Stage = new MenuStage(_s), Root = _ui,
            };
            _debug = new DebugView(_context);
            var a = _context.Actions;
            a.Play = Queue;
            a.CancelQueue = CancelQueue;
            a.LeaveMatch = LeaveMatch;
            a.Resume = ResumePlay;
            a.Reconnect = () => { _ui.ShowDialog(""); _s.Bridge.Connect(); };
            a.SignOut = SignOut;
            a.PartyCreateOrLeave = op => _s.Bridge.Send(new PartyOut { op = op });
            a.PartyKick = id => _s.Bridge.Send(new PartyOut { op = "kick", member = id });
            a.PartyJoin = code => _s.Bridge.Send(new PartyOut { op = "join", code = code });

            _ui.Register("auth", new AuthScreen(_context));
            _ui.Register("menu", new MenuScreen(_context));
            _ui.Register("queue", new QueueScreen(_context));
            _ui.Register("loading", new LoadingScreen(_context));
            _ui.Register("pause", new PauseScreen(_context));
            _ui.Register("connection", new ConnectionScreen(_context));
            _ui.Register("results", new ResultsScreen(_context));
        }

        void Begin()
        {
            _context.Stage.Show(Session.CharId);
            _context.Stage.Open().Forget();
            if (!_s.Bridge.HasToken)
            {
                _ui.ShowPage("auth");
                return;
            }
            Session.Resume((ok, error) =>
            {
                if (_run != null || _loading) return;
                _ui.ShowPage(ok ? "menu" : "auth");
                if (!ok) _ui.Get<AuthScreen>("auth").Explain(error);
            });
        }

        // ---- server messages

        void Listen(ServerEvents e)
        {
            e.Net += OnNet;
            e.Error += OnError;
            e.Queued += OnQueued;
            e.Party += p => Session.SetParty(p.code.Length > 0 ? p : null);
            e.Match += m => OnMatch(m).Forget();
            e.Roster += m => _run?.Context.SetRoster(m.roster);
            e.Storm += m => { if (Playing) _run.OnStorm(m); else _pendingStorm = m; };
            e.Chests += m => { if (Playing) _run.OnChests(m); else _pendingChests = m; };
            e.Offer += m => { if (Playing) _run.OnOffer(m); else _pendingOffer = m; };
            e.Round += m => { if (Playing) _run.OnRound(m); else _pendingRound = m; };
            e.Build += m => { if (Playing) _run.OnBuild(m); else _pendingBuild = m; };
            e.Move += m => { if (Playing) _run.OnMove(m); };
            e.Target += m => { if (Playing) _run.OnTarget(m); };
            e.Fallen += m => { if (Playing) _run.OnFallen(m); };
            e.Deck += m => { if (Playing) _run.OnDeck(m); else _pendingDeck = m; };
            e.Charge += m => { if (Playing) _run.OnCharge(m); };
            e.Pack += m => { if (Playing) _run.OnPack(m); else _pendingPack = m; };
            e.Hand += m => { if (Playing) _run.OnHand(m); else _pendingHand = m; };
            e.Result += OnResult;
            e.View += m => ApplyView(m).Forget();
        }

        async UniTaskVoid ApplyView(ViewMsg m)
        {
            if (_loading) await UniTask.WaitWhile(() => _loading);
            _debug.Apply(m, _run);
        }

        // What arrived while the island was still being built.
        StormMsg _pendingStorm;
        ChestsMsg _pendingChests;
        OfferMsg _pendingOffer;
        RoundMsg _pendingRound;
        BuildMsg _pendingBuild;
        DeckMsg _pendingDeck;
        HandMsg _pendingHand;
        PackMsg _pendingPack;
        ResultMsg _pendingResult;

        bool Playing => _run != null && _run.Loaded && !_loading;

        void OnNet(NetMsg m)
        {
            var screen = _ui.Get<ConnectionScreen>("connection");
            switch (m.state)
            {
                case "open":
                    if (_ui.Dialog == "connection") _ui.ShowDialog("");
                    // The server forgets the queue when the socket drops.
                    if (_ui.Page == "queue" && _queuedMode.Length > 0) SendQueue();
                    break;
                case "lost":
                    screen.Retrying(m.delay, _run != null, m.reason);
                    _ui.ShowDialog("connection");
                    break;
                case "replaced":
                case "auth":
                case "version":
                case "kicked":
                    screen.Final(m.state);
                    _ui.ShowDialog("connection");
                    _context.Controls.Release();
                    break;
            }
        }

        void OnError(ErrorMsg m)
        {
            if (m.code == "replaced" || m.code == "auth" || m.code == "version") return; // the close that follows explains it
            _ui.Toast(string.IsNullOrEmpty(m.msg) ? "Something went wrong. Try again." : m.msg, Palette.Blood);
            if (_ui.Page == "queue" && m.code != "rate_limited" && m.code != "restarting" && m.code != "not_saved") BackToMenu();
            // The match is gone on the server: aborted, or its place was needed while only watchers were left.
            if ((m.code == "match_aborted" || m.code == "match_closed") && _run != null) LeaveMatch();
        }

        void OnQueued(QueuedMsg m)
        {
            if (m.mode.Length == 0)
            {
                if (_ui.Page == "queue") BackToMenu();
                return;
            }
            _ui.ShowPage("queue");
            _ui.Get<QueueScreen>("queue").Apply(m);
        }

        void OnResult(ResultMsg m)
        {
            if (_loading)
            {
                _pendingResult = m; // a duel can end while the arena is still being built
                return;
            }
            // The server repeats a result that may have been lost with the connection.
            bool again = m.matchId.Length > 0 && m.matchId == _shownResult;
            if (again && !_resultPending) return;
            _shownResult = m.matchId;
            _resultPending = m.pending;
            if (!m.pending) Session.Refresh();
            if (again)
            {
                if (Playing) _ui.Get<ResultsScreen>("results").Fill(m, _run.Context, _run.FallenText);
                else _ui.Toast($"Match saved: +{m.xp:N0} experience", Palette.Gold);
                if (Playing && _run.Decided) _ui.Get<ResultsScreen>("results").MatchOver("");
                return;
            }
            if (!Playing)
            {
                // The match was left before the team was done.
                _ui.Toast(m.won ? $"Your team won without you: +{m.xp:N0} experience" : $"Match finished, place {m.place}: +{m.xp:N0} experience", Palette.Gold);
                return;
            }
            _run.OnResult(m);
            _ui.Get<ResultsScreen>("results").Fill(m, _run.Context, _run.FallenText);
            _resultIn = m.won ? 4f : 2.2f;
        }

        // The last fight ended while you were watching.
        void OnDecided(string winner)
        {
            _ui.Get<ResultsScreen>("results").MatchOver(winner);
            _resultShown = false;
            _resultIn = 4f;
        }

        // ---- queue

        void Queue()
        {
            if (Session.Character == null) return;
            _queuedMode = Session.ModeId;
            _queuedLoadout = Session.Loadout(Session.Character);
            _ui.ShowPage("queue");
            SendQueue();
        }

        void SendQueue()
        {
            _s.Bridge.Send(new QueueOut { mode = _queuedMode, charId = Session.CharId, loadout = _queuedLoadout, party = Session.Party.code });
        }

        void CancelQueue()
        {
            _s.Bridge.Send(new SimpleOut { t = "unqueue" });
            BackToMenu();
        }

        void BackToMenu()
        {
            _queuedMode = "";
            _ui.ShowPage("menu");
        }

        // ---- match

        async UniTaskVoid OnMatch(MatchMsg m)
        {
            if (_run != null && _run.Context.Info.matchId == m.matchId)
            {
                _run.Rejoin(m);
                return;
            }
            EndMatch();
            _loading = true;
            _queuedMode = "";
            _resultShown = false;
            _context.Stage.Close();
            var run = _run = new MatchRunner(_s, _context.Controls, m, _queuedLoadout ?? SavedLoadout(m));
            var screen = _ui.Get<LoadingScreen>("loading");
            screen.Begin(run.Context.Mode);
            _ui.ShowDialog("");
            _ui.ShowPage("loading");
            _sky.SetFog(run.Context.Mode.br ? 430f : 260f);
            await run.Load(screen.Set);
            if (_run != run) return; // left or replaced while loading
            _loading = false;
            _context.Controls.Pads.Clear();
            _hud = new Hud(_context, run);
            _ui.Get<ResultsScreen>("results").Bracket = _hud.Bracket;
            _ui.ShowPage("");
            FlushPending();
            _context.Controls.Capture();
        }

        // After a page reload in a running match nobody queued, so take what the player last had equipped.
        string[] SavedLoadout(MatchMsg m)
        {
            foreach (var r in m.roster)
                if (r.id == m.you && _s.Catalog.Character(r.charId) is CharacterInfo c) return Session.Loadout(c);
            return null;
        }

        void FlushPending()
        {
            if (_pendingBuild != null) _run.OnBuild(_pendingBuild);
            if (_pendingDeck != null) _run.OnDeck(_pendingDeck);
            if (_pendingHand != null) _run.OnHand(_pendingHand);
            if (_pendingPack != null) _run.OnPack(_pendingPack);
            if (_pendingStorm != null) _run.OnStorm(_pendingStorm);
            if (_pendingChests != null) _run.OnChests(_pendingChests);
            if (_pendingRound != null) _run.OnRound(_pendingRound);
            if (_pendingOffer != null) _run.OnOffer(_pendingOffer);
            _run.Signals.Decided = OnDecided;
            if (_pendingResult != null) OnResult(_pendingResult);
            ClearPending();
        }

        void ClearPending()
        {
            _pendingStorm = null;
            _pendingChests = null;
            _pendingOffer = null;
            _pendingRound = null;
            _pendingBuild = null;
            _pendingDeck = null; // or the next character would get Blackjack's cards and keys
            _pendingHand = null;
            _pendingPack = null;
            _pendingResult = null;
        }

        void EndMatch()
        {
            _hud?.Dispose();
            _hud = null;
            _run?.Dispose();
            _run = null;
            _loading = false;
            _resultIn = -1f;
            _context.Controls.Release();
        }

        void LeaveMatch()
        {
            _s.Bridge.Send(new SimpleOut { t = "leave" });
            EndMatch();
            ClearPending();
            _ui.ShowDialog("");
            _ui.ShowPage("menu");
            _context.Stage.Show(Session.CharId);
            _context.Stage.Open().Forget();
        }

        void ResumePlay()
        {
            _ui.ShowDialog("");
            _context.Controls.Capture();
        }

        void SignOut()
        {
            EndMatch();
            Session.SignOut(true);
            _ui.ShowDialog("");
            _ui.ShowPage("auth");
            _context.Stage.Open().Forget();
        }

        // ---- frame

        void Update()
        {
            float dt = Mathf.Min(Time.unscaledDeltaTime, MaxStep);
            if (_keeper.Tick(Time.unscaledDeltaTime)) ApplyGraphics();
            _ui.ShowSpeed(_s.Settings.ShowSpeed, _keeper);
            _context.Controls.Tick(_ui.Panel);
            _s.Events.Pump();
            if (Playing) TickMatch(dt);
            else _context.Stage.Tick(dt);
            _ui.Fit(Playing && !_ui.HasDialog);
            _ui.Navigate(_context.Controls, _hud != null && _hud.WantsPointer);
            _ui.Tick(dt);
            _s.Audio.Tick(gameCamera.transform.position, dt);
        }

        void TickMatch(float dt)
        {
            var controls = _context.Controls;
            bool draft = _hud.WantsPointer;
            if (draft && controls.Captured) controls.Release();
            // After the draft the game takes the pointer back by itself; where the browser refuses, a click does it.
            bool drafted = _drafting && !draft;
            _drafting = draft;
            if (!_ui.HasDialog && !draft && !controls.Captured && (drafted || Controls.Touch || Controls.Pad || controls.PrimaryPressed)) controls.Capture();
            // With a captured pointer the browser keeps Escape for itself; all we see is the pointer being freed.
            if (controls.TakeLostCapture() || controls.MenuPressed && !draft || controls.NavBack && _ui.Dialog == "pause") ToggleMenu();
            bool active = controls.Captured && !_ui.HasDialog;
            _run.Tick(dt, active);
            if (_debug.Distance > 0f) _run.Camera.DistanceGoal = _debug.Distance;
            _hud.Tick(dt, active, !active && !draft && !_ui.HasDialog && !_debug.Active, controls.Scores || _debug.Scores, _ui.HasDialog);

            if (_resultIn < 0f) return;
            _resultIn -= dt;
            if (_resultIn >= 0f || _resultShown) return;
            _resultShown = true;
            controls.Release();
            _hud.Quiet();
            _ui.ShowDialog("results");
        }

        void ToggleMenu()
        {
            if (_ui.Dialog == "pause") ResumePlay();
            else if (!_ui.HasDialog)
            {
                _context.Controls.Release();
                _ui.ShowDialog("pause");
            }
        }

        void LateUpdate()
        {
            float dt = Mathf.Min(Time.unscaledDeltaTime, MaxStep);
            if (Playing) _run.LateTick(dt);
            else _context.Stage.Draw();
        }
    }
}
