import { ChevronRight, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../app/auth/useAuth'
import { subscriptionsPreviewEnabled } from '../features/subscriptions/subscriptionsPreview'

const getGreeting = (hour: number) => {
  if (hour < 6) return 'Доброй ночи'
  if (hour < 12) return 'Доброе утро'
  if (hour < 18) return 'Добрый день'
  return 'Добрый вечер'
}

export function DashboardPage() {
  const { activeRole } = useAuth()

  return (
    <>
      <header className="bg-[#101914] px-6 pb-10 pt-12 text-white">
        <p className="text-sm font-bold uppercase tracking-[0.24em] text-[#a3e635]">CrossfitBuddy</p>
        <h1 className="mt-3 text-4xl font-black">{getGreeting(new Date().getHours())}!</h1>
      </header>
      {subscriptionsPreviewEnabled && activeRole === 'ATHLETE' && (
        <div className="p-6">
          <Link to="/trainers" className="flex items-center gap-3 rounded-2xl border border-stone-200 bg-white p-4 font-bold">
            <span className="grid size-10 place-items-center rounded-full bg-lime-100 text-lime-900"><Users size={20} aria-hidden="true" /></span>
            <span className="flex-1">Тренеры</span>
            <ChevronRight size={20} aria-hidden="true" />
          </Link>
        </div>
      )}
    </>
  )
}
