import { ageLabel, athleteInitials } from './resultFormat'
import type { ResultAthlete } from './types'

const genders = { MALE: 'Мужской', FEMALE: 'Женский', OTHER: 'Другой' }

export function AthleteIdentity({ athlete }: { athlete: ResultAthlete }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span aria-label={`Инициалы: ${athleteInitials(athlete.displayName)}`} className="flex size-12 shrink-0 items-center justify-center rounded-full bg-lime-100 font-bold text-lime-950">
        {athleteInitials(athlete.displayName)}
      </span>
      <div className="min-w-0">
        <h3 className="break-words text-lg font-bold">{athlete.displayName.trim() || 'Атлет'}</h3>
        <p className="text-sm text-stone-600">Пол: {athlete.gender ? genders[athlete.gender] : 'не указан'} · Возраст: {athlete.age === null ? 'не указан' : ageLabel(athlete.age)}</p>
      </div>
    </div>
  )
}
