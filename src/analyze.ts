import { getDomain } from 'tldts'
import { spamScore, tokenize } from './spam-features.ts'
import model from './spam-model.json' with { type: 'json' }

export type Finding = { title: string; evidence: string; weight: number }
export type Report = { findings: Finding[]; level: 'High risk' | 'Suspicious' | 'Inconclusive'; action: string; domain?: string; spamSignal?: boolean }

const rules = [
  { title: 'Pressure to act quickly', pattern: /\b(immediately|urgent|act now|tonight|within \d+ hours?|final warning|last chance)\b/i, weight: 1 },
  { title: 'Threat of account or service disruption', pattern: /\b(disconnect(?:ed|ion)?|suspend(?:ed|sion)?|account (?:will be )?(?:locked|closed)|service termination)\b/i, weight: 2 },
  { title: 'Payment requested', pattern: /\b(pay(?:ment)? (?:your|now|immediately|through|via)|pending bill|transfer (?:money|funds)|gift cards?|send (?:money|crypto))\b/i, weight: 2 },
  { title: 'Request for sensitive information', pattern: /\b(?:share|send|provide|enter|confirm|verify|tell us)\b[^.!?\n]{0,40}\b(?:otp|password|pin|verification code|one.time code|card number)\b/i, weight: 4 },
  { title: 'Possible job scam', pattern: /\b(registration fee|training fee|equipment fee|refundable deposit|pay to (?:start|apply)|recharge to unlock)\b/i, weight: 4 },
  { title: 'Unexpected reward', pattern: /\b(you(?: have|'ve)? won|claim your (?:prize|reward)|guaranteed returns?)\b/i, weight: 2 },
]

const shorteners = new Set(['bit.ly', 'tinyurl.com', 't.co', 'cutt.ly', 'is.gd', 'rb.gy', 'shorturl.at', 'rebrand.ly'])

export function parseLink(input: string): URL {
  const value = input.trim()
  if (!value || /\s/.test(value)) throw new Error('Enter one website address without spaces.')
  const url = new URL(value.startsWith('//') ? `https:${value}` : /^[a-z][\w+.-]*:\/\//i.test(value) ? value : `https://${value}`)
  if (!['https:', 'http:'].includes(url.protocol) || (!url.hostname.includes('.') && !url.hostname.startsWith('['))) {
    throw new Error('Enter a valid HTTP or HTTPS website address.')
  }
  return url
}

function inspectLink(url: URL): Finding[] {
  const findings: Finding[] = []
  const host = url.hostname.replace(/\.$/, '')
  const domain = getDomain(host, { allowPrivateDomains: true }) ?? host
  if (shorteners.has(domain)) findings.push({ title: 'Shortened destination', evidence: host, weight: 2 })
  if (url.username || url.password) findings.push({ title: 'Address contains a misleading user-info section', evidence: `Actual host: ${host}`, weight: 3 })
  if (/(^|\.)xn--/.test(host)) findings.push({ title: 'Internationalized domain worth verifying', evidence: host, weight: 1 })
  if (/^\d+\.\d+\.\d+\.\d+$|^\[/.test(host)) findings.push({ title: 'Direct IP address', evidence: host, weight: 2 })
  if (url.protocol === 'http:') findings.push({ title: 'Unencrypted HTTP address', evidence: host, weight: 1 })
  const subdomain = host.slice(0, -(domain.length + 1))
  if (/\.(com|org|net|gov|co|in)(\.|$)/i.test(subdomain)) findings.push({ title: 'Domain-like text appears in a subdomain', evidence: `Registered domain: ${domain}`, weight: 3 })
  return findings
}

function report(findings: Finding[], action: string): Report {
  const score = findings.reduce((sum, finding) => sum + finding.weight, 0)
  return { findings, level: score >= 4 ? 'High risk' : score > 0 ? 'Suspicious' : 'Inconclusive', action }
}

export function analyzeUrl(input: string): Report {
  const url = parseLink(input)
  return {
    ...report(inspectLink(url), 'Open the organization’s official app or type its known website address yourself. Verify the request there before sharing information or paying.'),
    domain: getDomain(url.hostname, { allowPrivateDomains: true }) ?? url.hostname,
  }
}

export function analyzeMessage(input: string): Report {
  const findings: Finding[] = rules.flatMap(rule => {
    const match = rule.pattern.exec(input)
    return match ? [{ title: rule.title, evidence: match[0], weight: rule.weight }] : []
  })
  const links = input.match(/(?:https?:\/\/|www\.)[^\s<>"`]+|\b(?:[a-z0-9-]+\.)+(?:com|org|net|in|co|ly|me|io|app|xyz)\b(?:\/[^\s<>"`]*)?/gi) ?? []
  const linkFindings = new Map<string, Finding>()
  for (const link of links) {
    try {
      for (const finding of inspectLink(parseLink(link.replace(/[).,!?;]+$/, '')))) {
        linkFindings.set(finding.title, finding)
      }
    } catch {
      // Ignore malformed candidates found inside ordinary prose.
    }
  }
  if (links.length && findings.some(finding => finding.weight >= 2)) {
    findings.push({ title: 'Link included alongside a warning sign', evidence: 'The message includes a web address. Verify the destination independently.', weight: 1 })
  }
  const action = findings.some(finding => finding.title === 'Possible job scam')
    ? 'Verify the role through the employer’s official careers page. Avoid sending money or documents until you confirm who contacted you.'
    : 'Verify the request using the organization’s official app, website, or a phone number you already trust. Avoid using contact details supplied in the message.'
  const result = report([...findings, ...linkFindings.values()], action)
  const spamSignal = spamScore(tokenize(input), model.weights, model.bias) >= model.threshold
  return {
    ...result,
    spamSignal,
    level: spamSignal && result.level === 'Inconclusive' ? 'Suspicious' : result.level,
  }
}
