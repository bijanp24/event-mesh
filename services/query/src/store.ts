import { BehaviorSubject, Observable, distinctUntilChanged, map } from 'rxjs'

export interface Store<T> {
  getValue(): T
  state$: Observable<T>
  select<R>(selector: (state: T) => R): Observable<R>
  update(updater: Partial<T> | ((prev: T) => Partial<T>)): void
  reset(): void
  destroy(): void
}

export function createStore<T extends object>(initialState: T): Store<T> {
  const subject = new BehaviorSubject<T>(initialState)
  return {
    getValue: () => subject.getValue(),
    state$: subject.asObservable(),
    select<R>(selector: (state: T) => R): Observable<R> {
      return subject.pipe(map(selector), distinctUntilChanged())
    },
    update(updater: Partial<T> | ((prev: T) => Partial<T>)): void {
      const current = subject.getValue()
      const partial = typeof updater === 'function' ? updater(current) : updater
      subject.next({ ...current, ...partial })
    },
    reset: () => subject.next(initialState),
    destroy: () => subject.complete(),
  }
}
