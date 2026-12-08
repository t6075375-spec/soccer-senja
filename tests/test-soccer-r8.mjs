// Ronde 8: the champions screen has something to show — the tournament path
// (semifinal + final scores) is recorded, and the champion flag is set only
// after winning both knockout matches. Also: no unbounded growth anywhere
// (replay snapshots capped at 40, tournament results at most 2 entries).
import { createWorld } from '../game/src/world.js';
import { createRandom } from '../game/src/random.js';

let pass = 0;
let fail = 0;
function check(name, ok) {
  if (ok) { pass += 1; console.log('PASS', name); }
  else { fail += 1; console.log('FAIL', name); }
}

// Win a tournament the honest way (through tournamentResult): semifinal,
// then the final.
const w = createWorld(createRandom(7), { tournament: true });
w.startTournament();
check('tournament starts in semifinal vs Biru Malam', w.state.tournament.round === 'semi' && w.state.opponent.full === 'Biru Malam');
w.state.score.red = 2; w.state.score.blue = 1;
check('semifinal win advances', w.tournamentResult() === 'advance');
check('round is now final', w.state.tournament.round === 'final');
w.resetMatch(w.state.tournament.opponents[1]); // main.js does this on advance
check('final is vs Kuning Petir', w.state.opponent.full === 'Kuning Petir');
w.state.score.red = 3; w.state.score.blue = 2;
check('final win is champion', w.tournamentResult() === 'champion');
check('champion flag set', w.state.champion === true);
check('two results recorded', w.state.tournament.results.length === 2);
check('semifinal result recorded', w.state.tournament.results[0].round === 'semi' && w.state.tournament.results[0].red === 2 && w.state.tournament.results[0].blue === 1);
check('final result recorded', w.state.tournament.results[1].round === 'final' && w.state.tournament.results[1].red === 3 && w.state.tournament.results[1].blue === 2);

// Losing the semifinal records one result and is out, never champion.
const w2 = createWorld(createRandom(8), { tournament: true });
w2.startTournament();
w2.state.score.red = 0; w2.state.score.blue = 2;
check('semifinal loss is out', w2.tournamentResult() === 'out');
check('no champion on loss', w2.state.champion === false);
check('one result recorded on loss', w2.state.tournament.results.length === 1);

// Replay snapshots stay capped over a long match (no unbounded growth).
// Budget 150 s, not 95 s: the 90 s match clock pauses during each 4 s goal
// celebration, so a 4-goal match needs ~6360 steps to end — the old 5700
// budget only passed while matches happened to have at most one goal.
const w3 = createWorld(createRandom(9));
w3.state.autoRed = true;
for (let i = 0; i < 60 * 150; i += 1) {
  const ev = w3.step(1 / 60, { dx: 0, dy: 0, shoot: false });
  if (ev & 4) break;
}
check('replay capped at 40 snapshots', w3.state.replay.length <= 40);
check('match ends', w3.state.phase === 'end');

console.log(fail === 0 ? 'ALL R8 TESTS PASSED' : `${fail} R8 TESTS FAILED`);
process.exit(fail === 0 ? 0 : 1);
