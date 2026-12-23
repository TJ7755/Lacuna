// The other ways to study a course open from the control that asked for them.
import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { ReactNode } from 'react';

interface StudySheetValue {
  openStudySheet: (courseId: string, anchor: HTMLElement) => void;
}

const StudySheetContext = createContext<StudySheetValue | null>(null);

export function useStudySheet(): StudySheetValue {
  const value = useContext(StudySheetContext);
  if (!value) throw new Error('useStudySheet must be used within the app shell');
  return value;
}

export function useStudySheetState() {
  const [sheet, setSheet] = useState<{ courseId: string; anchor: HTMLElement } | null>(null);
  const openStudySheet = useCallback(
    (courseId: string, anchor: HTMLElement) => setSheet({ courseId, anchor }),
    [],
  );
  const close = useCallback(() => setSheet(null), []);
  const value = useMemo(() => ({ openStudySheet }), [openStudySheet]);
  return { sheet, close, value };
}

export function StudySheetProvider({
  value,
  children,
}: {
  value: StudySheetValue;
  children: ReactNode;
}) {
  return <StudySheetContext.Provider value={value}>{children}</StudySheetContext.Provider>;
}
