import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { spamScore, tokenize } from '../src/spam-features.ts'

const source = process.argv[2]
if (!source) throw new Error('Pass the path to the UCI SMSSpamCollection file.')

const groups = [[], [], []]
const seen = new Set()
for (const line of readFileSync(source, 'utf8').split(/\r?\n/)) {
  const tab = line.indexOf('\t')
  const label = line.slice(0, tab)
  if (label !== 'ham' && label !== 'spam') continue
  const tokens = tokenize(line.slice(tab + 1))
  const key = [...tokens].sort().join(' ')
  if (!key || seen.has(key)) continue
  seen.add(key)
  const bucket = createHash('sha256').update(key).digest().readUInt32BE() % 100
  groups[bucket < 70 ? 0 : bucket < 85 ? 1 : 2].push({ tokens, spam: label === 'spam' })
}

const [train, validation, holdout] = groups
const counts = new Map()
let spamMessages = 0
for (const { tokens, spam } of train) {
  if (spam) spamMessages++
  for (const token of tokens) {
    const count = counts.get(token) ?? [0, 0]
    count[Number(spam)]++
    counts.set(token, count)
  }
}
const vocabulary = [...counts].filter(([, [ham, spam]]) => ham + spam >= 3)
const totals = vocabulary.reduce(([h, s], [, [ham, spam]]) => [h + ham, s + spam], [0, 0])
const weights = Object.fromEntries(vocabulary.map(([token, [ham, spam]]) => [
  token, Number(Math.log(((spam + 1) / (totals[1] + vocabulary.length)) / ((ham + 1) / (totals[0] + vocabulary.length))).toFixed(5)),
]))
const bias = Number(Math.log(spamMessages / (train.length - spamMessages)).toFixed(5))

function evaluate(samples, threshold) {
  const result = { truePositive: 0, falsePositive: 0, falseNegative: 0, trueNegative: 0 }
  for (const { tokens, spam } of samples) {
    const flagged = spamScore(tokens, weights, bias) >= threshold
    result[flagged ? (spam ? 'truePositive' : 'falsePositive') : (spam ? 'falseNegative' : 'trueNegative')]++
  }
  return result
}

let threshold
for (let candidate = 0; candidate <= 20; candidate += 0.5) {
  const { truePositive, falsePositive } = evaluate(validation, candidate)
  if (truePositive >= 20 && truePositive / (truePositive + falsePositive) >= 0.95) {
    threshold = candidate
    break
  }
}
if (threshold === undefined) throw new Error('Model did not meet the validation precision target.')
const metrics = evaluate(holdout, threshold)
writeFileSync(new URL('../src/spam-model.json', import.meta.url), JSON.stringify({ threshold, bias, weights, metrics }) + '\n')
console.log({ training: train.length, validation: validation.length, holdout: holdout.length, threshold, metrics })
