// The cases mirror the backend's tests/passwordSecurity.test.js, so a rule
// changed on one side only is noticed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { passwordProblem, generatePassword } from '../passwordPolicy.js';

const WEAK = ['', 'abc123', 'Short1!a', 'alllowercase1!', 'NOLOWERCASE1!', 'NoNumbers!!here', 'NoSymbols1234x',
  'Has spaces 1!Aa', 'Password123!', `Aa1!${'x'.repeat(70)}`, '$2a$Tr4in-Lamp#Ocean'];

test('weak passwords are rejected and the message never repeats them', () => {
  for (const password of WEAK) {
    const problem = passwordProblem(password);
    assert.ok(problem, `accepted a weak password of length ${password.length}`);
    if (password) assert.ok(!problem.includes(password));
  }
});

test('the email name and employee number are not allowed inside a password', () => {
  assert.ok(passwordProblem('Nimal.perera#1', { email: 'nimal.perera@slt.com.lk' }));
  assert.ok(passwordProblem('Xy!095756-abc', { employeeNumber: '095756' }));
});

test('strong and generated passwords are accepted', () => {
  assert.equal(passwordProblem('Tr4in-Lamp#Ocean', { email: 'a.user@slt.com.lk', employeeNumber: '095756' }), null);
  for (let i = 0; i < 200; i += 1) assert.equal(passwordProblem(generatePassword()), null);
});
