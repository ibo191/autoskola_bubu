import { test } from 'node:test';
import assert from 'node:assert/strict';
import { competitorRanking } from '../../src/lib/survey-competitors';
test('each school counts once per respondent including grouped entries', () => {
  const result = competitorRanking([
    { option_key: 'alternatives_2', note: 'Autoškola Novák, Alfa', n: 3 },
    { option_key: 'alternatives_3', note: 'novak; NOVÁK / Beta + Gama', n: 1 },
    { option_key: 'alternatives_1', note: 'Autoškola Alfa, s.r.o.', n: 1 },
    { option_key: 'first_11', note: 'Jinde', n: 8 },
  ]);
  assert.equal(result.respondents, 5);
  assert.deepEqual(
    result.rows.map((r) => [r.name, r.count, r.percent, r.rank]),
    [
      ['Alfa', 4, 80, 1],
      ['Autoškola Novák', 4, 80, 1],
      ['Beta', 1, 20, 3],
      ['Gama', 1, 20, 3],
    ],
  );
});
test('handles multiple names and ignores blanks, BuBu and unknown answers', () => {
  assert.deepEqual(
    competitorRanking([
      { option_key: 'alternatives_2', note: 'Autoškola A a Autoškola B', n: 1 },
    ]).rows.map((r) => r.name),
    ['Autoškola A', 'Autoškola B'],
  );
  assert.deepEqual(
    competitorRanking([
      { option_key: 'alternatives_1', note: ' ; nevím, Autoškola BuBu, -', n: 1 },
    ]),
    { respondents: 0, rows: [] },
  );
});
