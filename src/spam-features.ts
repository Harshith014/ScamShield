export function tokenize(input: string): string[] {
  return [...new Set(input.toLowerCase().replace(/https?:\/\/\S+|www\.\S+/g, ' urltoken ')
    .replace(/\d+/g, ' numtoken ').match(/[a-z]{2,}/g) ?? [])]
}

export function spamScore(tokens: string[], weights: Record<string, number>, bias: number) {
  let score = bias
  let matches = 0
  for (const token of tokens) {
    if (!Object.hasOwn(weights, token)) continue
    score += weights[token]
    matches++
  }
  return matches >= 3 ? score : -Infinity
}
