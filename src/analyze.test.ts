import assert from 'node:assert/strict'
import { test } from 'node:test'
import { analyzeMessage, analyzeUrl } from './analyze.ts'
import { analyzeQr } from './qr.ts'
import { translate } from './translations.ts'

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

test('QR links are analyzed and displayed without URL credentials', () => {
  const result = analyzeQr('https://secret:token@billing.example.com.account-check.example/pay')
  assert.equal(result.destination, 'https://billing.example.com.account-check.example/pay')
  assert.equal(result.report?.domain, 'account-check.example')
  assert.equal(result.report?.level, 'High risk')
  assert.doesNotMatch(JSON.stringify(result), /secret|token/)
})

test('QR content outside web links does not become a URL', () => {
  assert.deepEqual(analyzeQr('WIFI:T:WPA;S:Example;P:private;;'), {})
  assert.deepEqual(analyzeQr('javascript:alert(1)'), {})
  assert.deepEqual(analyzeQr('someone@example.com'), {})
  assert.equal(analyzeQr('example.com/pay').destination, 'https://example.com/pay')
})

test('job offer indicators work for English, Hindi and Telugu', () => {
  for (const message of [
    'You have a job offer. Pay a registration fee to start.',
    'नौकरी के लिए पहले 500 रुपये दें।',
    'ఉద్యోగం కోసం రిజిస్ట్రేషన్‌ ఫీజు చెల్లించండి.',
  ]) {
    const result = analyzeMessage(message)
    assert.equal(result.level, 'High risk')
    assert.equal(result.action, 'job')
    assert.equal(result.findings[0].title, 'Upfront fee for a job')
  }
  assert.equal(analyzeMessage('Registration fee for the chess tournament is 200.').action, 'message')
})

test('job offer without an interview is flagged separately from an upfront fee', () => {
  const result = analyzeMessage('ఇంటర్వ్యూ లేకుండా ఉద్యోగం ఇస్తాము.')
  assert.equal(result.level, 'Suspicious')
  assert.equal(result.findings[0].title, 'Job offered without an interview')
})

test('result localization preserves source excerpts and translates URL evidence labels', () => {
  assert.equal(translate('hi', 'High risk'), 'ज़्यादा जोखिम')
  assert.equal(translate('te', 'Upfront fee for a job'), 'ఉద్యోగం కోసం ముందే రుసుము అడిగారు')
  assert.equal(translate('hi', 'रजिस्ट्रेशन फीस'), 'रजिस्ट्रेशन फीस')
  assert.equal(translate('te', 'Actual host: example.com'), 'అసలు హోస్ట్: example.com')
})
