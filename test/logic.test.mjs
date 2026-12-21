// Play-test for the pure puzzle logic: full solution chain wins,
// wrong code is rejected, candle timer running out loses.
import assert from 'node:assert';
import { createGame, interact, enterCode, tick, objective, SAFE_CODE } from '../game/src/logic.js';

// Locked gates refuse out-of-order play.
let s = createGame(1);
assert.equal(interact(s, 'desk').ok, false, 'drawer locked without brass key');
assert.equal(interact(s, 'door').ok, false, 'door locked without silver key');
assert.equal(interact(s, 'lantern').ok, false, 'lantern dead without battery');
assert.equal(enterCode(s, '0000').ok, false, 'wrong code rejected');
assert.equal(s.wrongCodes, 1);

// Full solution chain -> win.
s = createGame(1);
assert.match(objective(s), /kunci/);
assert.equal(interact(s, 'rug').ok, true);
assert.ok(s.inventory.includes('brassKey'));
assert.equal(interact(s, 'desk').ok, true);
assert.ok(s.inventory.includes('battery') && s.inventory.includes('note'));
assert.equal(interact(s, 'note').ok, true);
assert.equal(interact(s, 'painting').ok, true);
assert.equal(s.flags.codeRevealed, false, 'painting hides code until UV');
assert.equal(interact(s, 'lantern').ok, true);
assert.equal(interact(s, 'painting').ok, true);
assert.equal(s.flags.codeRevealed, true, 'UV reveals code');
assert.equal(enterCode(s, SAFE_CODE).ok, true);
assert.ok(s.inventory.includes('silverKey') && s.inventory.includes('gear'));
assert.equal(interact(s, 'door').ok, false, 'dial still blocks the bolt');
assert.equal(interact(s, 'gearSlot').ok, true);
let guard = 0;
while (!s.flags.dialAligned && guard++ < 10) interact(s, 'dial');
assert.equal(s.flags.dialAligned, true, 'dial aligns on rune');
assert.equal(interact(s, 'door').ok, true);
assert.equal(s.phase, 'won');
console.log(`WIN path OK — moves=${s.moves}, wrongCodes=${s.wrongCodes}, timeLeft=${s.timeLeft}s`);

// Candle burns out -> lose.
s = createGame(2);
interact(s, 'rug');
tick(s, 299);
assert.equal(s.phase, 'playing');
tick(s, 2);
assert.equal(s.phase, 'lost');
assert.equal(interact(s, 'desk').ok, false, 'no moves after losing');
console.log('LOSE path OK — candle timer expiry locks the room');
console.log('All escape-room logic tests passed.');
