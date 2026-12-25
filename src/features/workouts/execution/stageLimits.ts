export function stageScoreLimit(field: string, timeLimitSeconds?: number | null) {
  if (field === 'completedMinutes' && timeLimitSeconds != null) return Math.floor(timeLimitSeconds / 60)
}
