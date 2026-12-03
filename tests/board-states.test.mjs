// The board-loop skill's "Who has the card" table is the model of the loop: a state with no
// owner or no way out is where cards stop. This keeps the table whole and the routine in step.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const skill = read('kit/.claude/skills/board-loop/SKILL.md');
const pickup = read('kit/.agents/routines/board-pickup.md');
const config = JSON.parse(read('kit/.agents/lamaquinita.json'));

const rows = skill
  .split('<!-- states:start -->')[1]
  .split('<!-- states:end -->')[0]
  .trim()
  .split('\n')
  .slice(2)
  .map((line) => line.split('|').slice(1, -1).map((cell) => cell.trim()))
  .map(([status, when, owner, wayOut]) => ({ status: status.replace(/`/g, ''), when, owner, wayOut }));

test('every open status has a row, and every row has an owner and a way out', () => {
  for (const status of ['Backlog', 'To do', 'In progress', 'Review', 'Accepted']) {
    assert.ok(rows.some((r) => r.status === status), `no row for ${status}`);
  }
  for (const r of rows) {
    assert.match(r.owner, /^(person|agent|sweep)$/, `${r.status} / ${r.when}: owner`);
    assert.ok(r.wayOut.length > 10, `${r.status} / ${r.when}: way out`);
    assert.notEqual(r.status, 'Done');
    assert.notEqual(r.status, 'Canceled');
  }
});

test('a card that waits for a person is in Backlog, Review or a card a person moved by hand', () => {
  for (const r of rows.filter((x) => x.owner === 'person')) {
    assert.ok(r.status !== 'To do', `To do must never wait for a person: ${r.when}`);
    assert.ok(r.status !== 'Accepted', `Accepted must never wait for a person: ${r.when}`);
    if (r.status === 'In progress') assert.match(r.when, /a person moved it by hand/);
  }
});

test('the routine parks nothing in To do or Backlog and reads only settings that exist', () => {
  assert.doesNotMatch(pickup, /goes back to\s+`To do`/);
  assert.doesNotMatch(skill, /move the card to `Backlog`/);
  const flat = (o, pre = '') =>
    Object.entries(o).flatMap(([k, v]) =>
      v && typeof v === 'object' && !Array.isArray(v) ? [pre + k, ...flat(v, `${pre}${k}.`)] : [pre + k],
    );
  const known = new Set(flat(config));
  const used = [...`${skill}\n${pickup}`.matchAll(/`((?:merge|checks|evidence|workflow|incidents)\.[A-Za-z]+|claimStaleHours|maxAutoReturns|maxInProgress|claimWaitSeconds)`/g)].map((m) => m[1]);
  assert.ok(used.length > 5);
  for (const name of used) assert.ok(known.has(name), `setting ${name} is not in lamaquinita.json`);
});
