import { getDomain } from 'tldts'
import { spamScore, tokenize } from './spam-features.ts'
import model from './spam-model.json' with { type: 'json' }

export type Finding = { title: string; evidence: string; weight: number }
export type Action = 'message' | 'job' | 'url'
export type Report = { findings: Finding[]; level: 'High risk' | 'Suspicious' | 'Inconclusive'; action: Action; domain?: string; spamSignal?: boolean }

const rules = [
  { title: 'Pressure to act quickly', pattern: /\b(immediately|urgent|act now|tonight|within \d+ hours?|final warning|last chance)\b|तुरंत|अभी करें|आज रात|अंतिम चेतावनी|చివరి హెచ్చరిక|వెంటనే|ఈ రాత్రి/iu, weight: 1 },
  { title: 'Threat of account or service disruption', pattern: /\b(disconnect(?:ed|ion)?|suspend(?:ed|sion)?|account (?:will be )?(?:locked|closed)|service termination)\b|(?:बिजली|खाता|सेवा)[^।\n]{0,40}(?:काट|बंद|निलंबित)|(?:విద్యుత్|కరెంట్|ఖాతా|సేవ)[^.\n]{0,50}(?:నిలిపి|తొలగి|బ్లాక్|కట్|మూసి)/iu, weight: 2 },
  { title: 'Payment requested', pattern: /\b(pay(?:ment)? (?:your|now|immediately|through|via)|pending bill|transfer (?:money|funds)|gift cards?|send (?:money|crypto))\b|बकाया बिल|भुगतान करें|पैसे भेजें|రుసుము చెల్లించండి|బిల్లు చెల్లించండి|చెల్లింపు చేయండి|డబ్బు పంపండి/iu, weight: 2 },
  { title: 'Request for sensitive information', pattern: /\b(?:share|send|provide|enter|confirm|verify|tell us)\b[^.!?\n]{0,40}\b(?:otp|password|pin|verification code|one.time code|card number)\b|(?:ओटीपी|otp|पासवर्ड|पिन)[^।\n]{0,28}(?:भेजें|बताएं|साझा करें|दें|दर्ज करें)|(?:ఓటీపీ|otp|పాస్వర్డ్|పాస్ వర్డ్|పిన్)[^.\n]{0,32}(?:పంపండి|చెప్పండి|షేర్ చేయండి|నమోదు చేయండి)/iu, weight: 4 },
  { title: 'Unexpected reward', pattern: /\b(you(?: have|'ve)? won|claim your (?:prize|reward)|guaranteed returns?)\b|इनाम जीत|पुरस्कार जीता|बधाई[^।\n]{0,25}लॉटरी|బహుమతి గెలు|లాటరీ గెలి/iu, weight: 2 },
]

const jobContext = /\b(?:job|hire[ds]?|hiring|recruit(?:er|ment)?|employment|salary|interview|work from home|vacanc(?:y|ies)|joining|offer letter|employer)\b|नौकरी|रोजगार|भर्ती|वेतन|इंटरव्यू|साक्षात्कार|ఉద్యోగం|ఉద్యోగానికి|నియామకం|జీతం|ఇంటర్వ్యూ|వర్క్ ఫ్రమ్ హోమ్/iu
const jobRules = [
  { title: 'Upfront fee for a job', pattern: /\b(?:registration fee|training fee|equipment fee|refundable deposit|security deposit|pay to (?:start|apply)|recharge to unlock|processing fee|joining fee|upfront payment)\b|(?:रजिस्ट्रेशन|पंजीकरण|प्रशिक्षण|ट्रेनिंग|जॉइनिंग|प्रोसेसिंग)\s*(?:फीस|शुल्क)|(?:रकम|पैसे) जमा|सुरक्षा जमा|पहले[^।\n]{0,35}(?:रुपये|रुपए|पैसे)[^।\n]{0,18}(?:दें|भेजें|जमा करें)|(?:రిజిస్ట్రేషన్|నమోదు|శిక్షణ|ప్రాసెసింగ్|జాయినింగ్)\s*(?:ఫీజు|రుసుము)|(?:సెక్యూరిటీ|భద్రతా) డిపాజిట్|ముందుగా[^.\n]{0,30}చెల్లించండి/iu, weight: 4 },
  { title: 'Job offered without an interview', pattern: /\b(?:no interview (?:needed|required)|without (?:an? )?interview|hired on the spot)\b|बिना (?:इंटरव्यू|साक्षात्कार)|(?:इंटरव्यू|साक्षात्कार) की ज़रूरत नहीं|ఇంటర్వ్యూ లేకుండా|ఇంటర్వ్యూ అవసరం లేదు/iu, weight: 2 },
  { title: 'Money required to unlock earnings', pattern: /\b(?:deposit|recharge|pay)\b[^.!?\n]{0,65}\b(?:unlock|withdraw)\b|(?:निकासी|कमाई)[^।\n]{0,35}(?:रिचार्ज|जमा करें)|(?:విత్‌డ్రా|డబ్బు తీసుకోవడానికి)[^.\n]{0,45}(?:డిపాజిట్|రీఛార్జ్|చెల్లించండి)/iu, weight: 4 },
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

function report(findings: Finding[], action: Action): Report {
  const score = findings.reduce((sum, finding) => sum + finding.weight, 0)
  return { findings, level: score >= 4 ? 'High risk' : score > 0 ? 'Suspicious' : 'Inconclusive', action }
}

export function analyzeUrl(input: string): Report {
  const url = parseLink(input)
  return {
    ...report(inspectLink(url), 'url'),
    domain: getDomain(url.hostname, { allowPrivateDomains: true }) ?? url.hostname,
  }
}

export function analyzeMessage(input: string): Report {
  // OCR may insert invisible joiners between a word and the next space.
  const ruleText = input.normalize('NFC').replace(/[\u200B-\u200D\uFEFF]/g, '')
  const isJobOffer = jobContext.test(ruleText)
  const applicableRules = isJobOffer ? [...rules, ...jobRules] : rules
  const findings: Finding[] = applicableRules.flatMap(rule => {
    const match = rule.pattern.exec(ruleText)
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
  const jobWarning = isJobOffer && findings.some(finding => jobRules.some(rule => rule.title === finding.title))
  const result = report([...findings, ...linkFindings.values()], jobWarning ? 'job' : 'message')
  const spamSignal = !/[\p{Script=Devanagari}\p{Script=Telugu}]/u.test(input)
    && spamScore(tokenize(input), model.weights, model.bias) >= model.threshold
  return {
    ...result,
    spamSignal,
    level: spamSignal && result.level === 'Inconclusive' ? 'Suspicious' : result.level,
  }
}
