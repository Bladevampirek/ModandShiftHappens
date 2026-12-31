COMBATIVE STICKS — EVIL GENIUS / CLONE PROTOCOL
STANDALONE PLAYTEST · V2

1. Extract EVERY file in this ZIP together. Open index.html in a current Edge, Chrome, or Firefox.
2. Choose MOD or Shift Happens and import your completed Stages 1–3 compressed campaign JSON.GZ.
   The imported mode is recognized automatically. Old plain JSON imports remain accepted.
   A run from the other mode cannot serve as an honest typing/mouse benchmark.
3. START BATTLE. For Shift Happens, first complete a Shift Happens campaign and export it.
4. On the result screen, EXPORT COMPRESSED RUN to share the Stage 4 telemetry with us.
   For an export containing a Stage 4 recording, the standalone menu offers Watch Replay and
   Challenge Stage 4 Ghost, comparing your new score against the imported Stage 4 score.
   Replay reconstructs the arena and stored input sequence; it uses captured wave scores.
   Ghost Challenge leaves live controls entirely yours and is not leaderboard-eligible.

GAMEPLAY
Nine scoring waves: reaction, accuracy, burst, reload rhythm, tracking/typing flow, defense,
pressure, rescue/precision, final exam. Every wave gives exactly one point. You must finish all
nine waves and the full rap section, even if the winner is mathematically decided. The opponent
is built afresh from the imported run: recorded misses, successes, spacing, cursor-trail segments,
reload habits, control reactions, civilian outcomes and typing input timing/correctness where
available. It does not use a fixed Mr. Bad Butt difficulty. In comparable challenge slots an equal
performance counts for Joseph, with a small 0.5-percentage-point tolerance and participation
required. The original coordinates are translated onto the new targets. Some benchmark measures
(track-circle hold and new defense cues) are inferred from related prior telemetry, not measured
in an identical prior challenge.

MOD: left click cyan targets; right click (or R/Enter) reload. A cyan tracking ring follows the
music-clocked route; no button-hold needed. Extra-large hitbox is the default; change in the menu.
Shift Happens: type the displayed text; wrong keys consume an error round; Enter reloads.
Both: arrows left/right to lean and Down/End/Space to crouch when a defense cue activates.
You may click the displayed defensive choices too. Escape pauses; fullscreen and Sinden border
are on the HUD. You begin this standalone boss trial with 100 HP and eight rounds.
Every lost wave deals damage (12–16 HP); defeat at zero HP plays a random loss cutscene and ends
the battle immediately. Otherwise the 9-wave score determines the winner. No checkpoints, retry
restarts from the beginning with the same imported calibration. All five loss clips are shared
by both modes; no immediate repeat within a selection. Successful progress and failed-wave
counterattack clips pause the background rap and resume from precisely the paused video time.

MEDIA
media/mod-rap.mp4 and media/shift-rap.mp4 are the original supplied finished rap-with-music videos.
You may replace a file with a same-cut, same-phrase-timed edit. If timings change, edit timings.js;
it contains separate nine-wave cue ranges and the outcome transition for each mode. Cues were
estimated from the actual video timing / audio alignment, not manually aligned to each lyric.
Victory plays the supplied video through its embedded ending/credits. Points defeat diverts near
the end of the rap before the embedded victory scene; health defeat interrupts immediately.
No separate after-credits telegraph, radio tier endings or external credits are integrated yet.
The supplied counterattack and loss clips are used as delivered. No external service or SQL.

TESTING
Actual supplied MOD campaign: 480 shots, 328 hits, 3 completed stages, 0 retries. Simulated
state-machine tests used that exact profile: ideal play 9–0, no-input defeat at wave 8, 4–5
points defeat after all nine waves with 28 HP, and replay preserved 9–0. Shift mode passed a
synthetic typing profile test; a real Shift gameplay export is still required to tune and validate
its ghost. All JS passed syntax checks. Actual interactive browser / Sinden gameplay and
phrase-level timing still need user testing. The provided video files are external and must
remain beside the HTML. Stage 4 is a first prototype, independent of the campaign V6 ZIP.

V2 — RAP ANCHORS + ALIGNED TELEMETRY
- Original P35 source clip matched visually at ~108.2 s in BOTH finished videos; wave 5
  tracking / typing flow aligns with the clone-precision section. Original per-mode P47 clips
  matched at ~145.0 s, so wave 7 is the pressure challenge. Shift begins with the original
  120 WPM OR 0 BPM title phrase (digits enabled); MOD begins a rapid target sequence.
  Defense ends before that cue. Wave 8 is rescue. All other cues are provisional timing windows.
  The full lyrics could not be recovered or listened to in this session. This is not exact
  phrase-by-phrase transcription.
- Rap cue editor lets you listen and adjust each mode's nine phase boundaries against the MP4.
  Changes apply to live gameplay, stored locally where supported. Replays store their cue map.
  V1 replay uses the old ordering and cue windows; old replays can lack exact reload information.
- Defense HUD displays the required directional/crouch key with GO activation. Arrow Left/Right,
  Down/End/Space or supported clickable defense buttons.
- Stage 1-inspired report separates Joseph (cyan) and Evil Genius (purple) wave wins, percentages,
  mini-bars, reload timing, and one concise personalized performance goal tip.
- Select Top 20%, 10%, 5%, or 1% after importing (default follows campaign difficulty).
  Goals correspond to 5, 6, 7, or 9 wave wins and all nine completed; they are game training
  benchmarks, not empirical leaderboard percentiles. Reload tip only if blocked empty inputs
  indicate meaningful harm; early tactical reloads themselves are not penalties.
- State-machine tests passed again for MOD real data and synthetic typing, including a 4–5
  full-wave loss, replay, success and health depletion. No real Sinden/browser playtest was
  possible in this environment, so please test live controls and layout.
