import { useLayoutEffect, useRef } from 'react'
import { ACCESS_TOKEN_KEY } from '../../../api/http'

// Обработчики useMutation продолжают работать и после ухода со страницы.
export function useWorkoutRequestGuard(accountKey: string, workoutId: string) {
  const scope = useRef<object | null>(null)
  useLayoutEffect(() => {
    scope.current = {}
    return () => { scope.current = null }
  }, [accountKey, workoutId])

  return () => {
    const origin = scope.current
    const token = localStorage.getItem(ACCESS_TOKEN_KEY)
    return () => origin !== null && origin === scope.current && token === localStorage.getItem(ACCESS_TOKEN_KEY)
  }
}
