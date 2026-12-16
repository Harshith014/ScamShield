import assert from 'node:assert/strict'
import { test } from 'node:test'
import { analyzeMessage, analyzeUrl } from './analyze.ts'

test('an urgent disconnection and payment request is high risk', () => {
  const result = analyzeMessage('Your electricity will be disconnected tonight. Pay your pending bill immediately.')
  assert.equal(result.level, 'High risk')
  assert.equal(result.findings.length, 3)
})

test('a legitimate-looking appointment remains inconclusive', () => {
  assert.equal(analyzeMessage('Your appointment is confirmed for 10 AM tomorrow.').level, 'Inconclusive')
})

test('a lookalike subdomain uses the registrable domain in the result', () => {
  const result = analyzeUrl('https://billing.example.com.account-check.example/pay')
  assert.equal(result.domain, 'account-check.example')
  assert.equal(result.level, 'Suspicious')
})

test('URL credentials and invalid schemes are handled without displaying credentials', () => {
  const result = analyzeUrl('https://secret:token@verify.example/')
  assert.equal(result.domain, 'verify.example')
  assert.doesNotMatch(JSON.stringify(result), /secret|token/)
  assert.throws(() => analyzeUrl('file:///C:/example'))
})

test('the trained model can flag spam even when no explicit rule matches', () => {
  const result = analyzeMessage('Free entry to our weekly competition. Text WIN to receive your voucher.')
  assert.deepEqual(result.findings, [])
  assert.equal(result.spamSignal, true)
  assert.equal(result.level, 'Suspicious')
})
