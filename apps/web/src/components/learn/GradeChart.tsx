import { useMemo } from 'react';
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useChartColours } from '../analytics/useChartColours';
import type { SessionSummary } from './types';

const GRADE_LABELS: Record<number, string> = { 1: 'Again', 2: 'Hard', 3: 'Good', 4: 'Easy' };

export default function GradeChart({ events }: Pick<SessionSummary, 'events'>) {
  const c = useChartColours();
  const gradeData = useMemo(() => {
    const counts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
    for (const e of events) counts[e.grade]++;
    return [1, 2, 3, 4].map((g) => ({
      grade: GRADE_LABELS[g],
      count: counts[g],
      g,
    }));
  }, [events]);

  const gradeColour = (g: number) =>
    g === 1 ? c.inkFaint : g === 2 ? c.inkSoft : g === 3 ? c.accent : c.positive;

  return (
    <ResponsiveContainer width="100%" height={192}>
      <BarChart data={gradeData} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
        <XAxis
          dataKey="grade"
          stroke={c.inkFaint}
          tick={{ fill: c.inkFaint, fontSize: 12 }}
          tickLine={false}
        />
        <YAxis
          allowDecimals={false}
          stroke={c.inkFaint}
          tick={{ fill: c.inkFaint, fontSize: 11 }}
          tickLine={false}
          width={32}
        />
        <Tooltip
          separator=": "
          cursor={{ fill: c.line, opacity: 0.4 }}
          contentStyle={{
            background: c.surface,
            border: `1px solid ${c.line}`,
            borderRadius: 10,
            color: c.ink,
            fontSize: 13,
          }}
          formatter={(v) => [v, 'Cards']}
        />
        <Bar dataKey="count" isAnimationActive={false} radius={[6, 6, 0, 0]}>
          {gradeData.map((d) => (
            <Cell key={d.g} fill={gradeColour(d.g)} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
