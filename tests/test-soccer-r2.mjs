import { createWorld, EVENT_END, EVENT_PASS } from '/home/hatch/workspace/make-fun/soccer-game/game/src/world.js';
import { createRandom } from '/home/hatch/workspace/make-fun/soccer-game/game/src/random.js';
import { OPPONENTS, STEP } from '/home/hatch/workspace/make-fun/soccer-game/game/src/config.js';

let fails = 0;
function check(name, ok, extra='') { console.log((ok?'PASS':'FAIL')+' '+name, extra); if(!ok) fails++; }

// 1. Possession adds up to elapsed time, and kickoff timer is set at start.
{
  const w = createWorld(createRandom(42), {});
  check('kickoff timer set at start', w.state.kickoff.timer > 0 && w.state.kickoff.team==='red', JSON.stringify(w.state.kickoff));
  w.state.autoRed = true;
  for (let i=0;i<60*30;i++) w.step(STEP, {dx:0,dy:0,shoot:false,pass:false,sprint:false});
  const s=w.state.stats;
  check('possession sums to elapsed', Math.abs((s.possessionRed+s.possessionBlue)-w.state.elapsed) < 0.1, `red=${s.possessionRed.toFixed(1)} blue=${s.possessionBlue.toFixed(1)} elapsed=${w.state.elapsed.toFixed(1)}`);
  check('kickoff timer decays during play', w.state.kickoff.timer <= 0, `timer=${w.state.kickoff.timer}`);
}

// 2. A red shot toward goal counts (and records lastKick), and a pass returns
// EVENT_PASS. Shots no longer always land on target: since round 3 a shot
// aims at a corner with a +-30 px spread, so ~20% go wide or over the bar —
// the check is statistical over 20 seeds, not a single shot.
{
  let shots = 0, onTarget = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const w = createWorld(createRandom(seed * 31 + 7), {});
    const s = w.state; const c = s.players[s.controlled];
    s.ball.x = c.x + 10; s.ball.y = c.y; s.ball.vx = 0; s.ball.vy = 0;
    w.step(STEP, { dx: 0, dy: 0, shoot: true, pass: false, sprint: false });
    shots += s.stats.shots;
    onTarget += s.stats.shotsOnTarget;
  }
  check('every shot counted', shots === 20, `shots=${shots}`);
  check('most shots on target, some wide', onTarget >= 12 && onTarget <= 19, `onTarget=${onTarget}/20`);
  const w = createWorld(createRandom(7), {});
  const s = w.state; const c = s.players[s.controlled];
  s.ball.x = c.x + 10; s.ball.y = c.y; s.ball.vx = 0; s.ball.vy = 0;
  w.step(STEP, { dx: 0, dy: 0, shoot: true, pass: false, sprint: false });
  check('lastKick recorded', s.lastKick.player === s.controlled && s.lastKick.at >= 0, JSON.stringify(s.lastKick));
  const w2 = createWorld(createRandom(7), {});
  const s2=w2.state; const c2=s2.players[s2.controlled];
  s2.ball.x=c2.x+10; s2.ball.y=c2.y;
  const ev2 = w2.step(STEP, {dx:0,dy:0,shoot:false,pass:true,sprint:false});
  check('pass returns EVENT_PASS', (ev2 & EVENT_PASS)!==0, `events=${ev2} passes=${s2.stats.passes}`);
}

// 3. Tournament final is harder: blue speed boosted after advancing.
{
  const w = createWorld(createRandom(7), {});
  w.startTournament();
  const semiSpeed = w.state.players.find(p=>p.team==='blue'&&p.role==='fw').speed;
  w.state.score.red=2; w.state.score.blue=0;
  check('semi result advance', w.tournamentResult()==='advance');
  w.resetMatch(w.state.tournament.opponents[1]);
  const finalSpeed = w.state.players.find(p=>p.team==='blue'&&p.role==='fw').speed;
  // Final opponent is Kuning Petir (OPPONENTS[2]); its speed is the role
  // speed times its skill times the final boost (1.05 since round 9 —
  // raised from 1.03 so the final is clearly harder than the semifinal).
  // The old expectations (skill 1.12, boost 1.08; then boost 1.03)
  // predate the round-5 rebalance and the round-9 final-boost raise, so
  // this checks the mechanism, not a magic number: the final speed must
  // exceed the un-boosted skill speed, and the boost flag must be set.
  const boost = finalSpeed / (330 * OPPONENTS[2].skill);
  check('final boost applied', w.state.finalBoost === true && boost > 1, `semi=${semiSpeed.toFixed(1)} final=${finalSpeed.toFixed(1)} boost=${boost.toFixed(2)}`);
}

// 4. Full matches still end, with stats populated, for every opponent.
{
  let goals=0, ends=0;
  for (const opp of [0,1,2,3]) for (let sd=1; sd<=2; sd++) {
    const w = createWorld(createRandom(sd*100+opp), {opponent:opp});
    w.state.autoRed = true;
    let ev=0, steps=0;
    while (steps < 60*200) { ev=w.step(STEP,{dx:0,dy:0,shoot:false,pass:false,sprint:false}); steps++; if (ev & EVENT_END || w.state.phase==='end') break; }
    goals += w.state.score.red + w.state.score.blue;
    if (w.state.phase==='end') ends++;
    const st=w.state.stats;
    check(`opp${opp} seed${sd} ends ${w.state.score.red}-${w.state.score.blue}`, w.state.phase==='end', `poss=${st.possessionRed.toFixed(0)}/${st.possessionBlue.toFixed(0)} shots=${st.shots} passes=${st.passes}`);
  }
  console.log('total goals in 8 matches:', goals, 'ended:', ends+'/8');
}
console.log(fails===0 ? 'ALL R2 TESTS PASSED' : fails+' TESTS FAILED');
process.exit(fails?1:0);
