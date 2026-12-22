import { createContext, useContext, useLayoutEffect } from 'react';

/**
 * A page doing real work asks the shell to put its navigation away until it lets go.
 * Each page holds its own request: a departing page may let go after the next has asked.
 */
export const ImmersiveContext = createContext<() => () => void>(() => () => {});

export function useImmersive(immersive: boolean): void {
  const ask = useContext(ImmersiveContext);
  useLayoutEffect(() => (immersive ? ask() : undefined), [immersive, ask]);
}
