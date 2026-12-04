import { useLayoutEffect, useSyncExternalStore } from 'react'
import { getWorkoutDraft, discardWorkoutDraft, type WorkoutDraft } from './workoutDraft'

type SaveHandlers = {
  onSuccess: (id: string) => void
  onError: (error: unknown, stageIds: number[]) => void
}

const pending = new WeakSet<WorkoutDraft>()
const forms = new WeakMap<WorkoutDraft, SaveHandlers>()
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((listener) => listener())
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function useWorkoutSave(draft: WorkoutDraft, handlers: SaveHandlers) {
  const saving = useSyncExternalStore(subscribe, () => pending.has(draft))
  useLayoutEffect(() => {
    forms.set(draft, handlers)
    return () => { forms.delete(draft) }
  }, [draft, handlers])

  const save = async (stageIds: number[], persist: () => Promise<string>) => {
    if (pending.has(draft) || getWorkoutDraft() !== draft) return
    pending.add(draft)
    notify()
    try {
      const id = await persist()
      if (getWorkoutDraft() === draft) {
        forms.get(draft)?.onSuccess(id)
      }
      discardWorkoutDraft(draft)
    } catch (error) {
      if (getWorkoutDraft() === draft) forms.get(draft)?.onError(error, stageIds)
    } finally {
      pending.delete(draft)
      notify()
    }
  }

  return { saving, save }
}
