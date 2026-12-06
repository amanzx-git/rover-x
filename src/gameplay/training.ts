export const observations = ['Red signal', 'Green signal', 'Left-turn sign', 'Checkpoint'] as const
export const ruleActions = ['Stop', 'Move forward', 'Turn left', 'Turn right', 'Wait'] as const
export type Observation = typeof observations[number]
export type RuleAction = typeof ruleActions[number]
export type Sample = { observation: Observation; label: Observation }

export function recognize(samples: Sample[], observation: Observation) {
  const matching = samples.filter((sample) => sample.observation === observation)
  return observations.reduce<{ label?: Observation; count: number }>((best, label) => {
    const count = matching.filter((sample) => sample.label === label).length
    return count > best.count ? { label, count } : best
  }, { count: 0 }).label
}
