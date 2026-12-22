import { createContext, useContext, useLayoutEffect } from 'react';

/** A page that has started real work asks the shell to put its navigation away. */
export const ImmersiveContext = createContext<(immersive: boolean) => void>(() => {});

export function useImmersive(immersive: boolean): void {
  const set = useContext(ImmersiveContext);
  useLayoutEffect(() => {
    set(immersive);
  }, [immersive, set]);
  useLayoutEffect(() => () => set(false), [set]);
}
