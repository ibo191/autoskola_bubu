import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  questions,
  activeQuestions,
  validAnswers,
  type Answers,
} from '../../src/lib/enrollment-survey';
import { submission } from '../../src/lib/server/enrollment-survey';
const answers: Answers = Object.fromEntries(activeQuestions({}).map((q) => [q.id, [0]]));
test('survey requires all applicable answers and excludes irrelevant parent details', () => {
  assert.equal(questions.length, 15);
  assert.ok(validAnswers(answers));
  assert.ok(!validAnswers({ ...answers, parents: [1] }));
  assert.ok(validAnswers({ ...answers, parents: [3], parentReasons: [1, 3] }));
  assert.ok(!validAnswers({ ...answers, parentReasons: [1] }));
  assert.ok(!validAnswers({ ...answers, decision: [] }));
});
test('survey rejects extra fields, unavailable options, duplicate and exclusive selections', () => {
  for (const change of [
    { research: [1, 9] },
    { research: [1, 1] },
    { reasons: [1, 2, 3, 4] },
    { payer: [0, 1] },
    { branch: [3] },
    { other: [1] },
  ] as Answers[])
    assert.ok(!validAnswers({ ...answers, ...change }));
  const data = { id: crypto.randomUUID(), channel: 'link', answers };
  assert.ok(submission.safeParse(data).success);
  assert.ok(!submission.safeParse({ ...data, email: 'unexpected' }).success);
});

test('other responses must match the selected options and retired responses cannot be submitted', () => {
  const data = {
    id: crypto.randomUUID(),
    channel: 'link',
    answers: { ...answers, first: [11], research: [8, 13] },
  };
  const details = { first_11: 'Škola', research_8: 'Časopis', research_13: 'Perplexity' };
  assert.ok(submission.safeParse({ ...data, details }).success);
  for (const invalid of [
    {},
    { ...details, first_11: ' ' },
    { ...details, extra: 'test' },
    { ...details, research_8: 'a'.repeat(161) },
  ])
    assert.ok(!submission.safeParse({ ...data, details: invalid }).success);
  assert.ok(!validAnswers({ ...answers, first: [10] }));
  assert.ok(!validAnswers({ ...answers, research: [7] }));
  assert.ok(validAnswers({ ...answers, research: [10, 11, 12] }));
});

test('school names are optional and only accepted for the selected number of alternatives', () => {
  const base = { id: crypto.randomUUID(), channel: 'link' };
  for (const n of [1, 2, 3]) {
    const data = { ...base, answers: { ...answers, alternatives: [n] } };
    assert.ok(submission.safeParse(data).success);
    assert.ok(
      submission.safeParse({
        ...data,
        details: { ['alternatives_' + n]: 'Autoškola A, Autoškola B' },
      }).success,
    );
    assert.ok(
      !submission.safeParse({ ...data, details: { ['alternatives_' + (n === 1 ? 2 : 1)]: 'A' } })
        .success,
    );
  }
  assert.ok(!submission.safeParse({ ...base, answers, details: { alternatives_1: 'A' } }).success);
});
