import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { domAnimation, LazyMotion } from 'motion/react';
import { StudyGradeButton } from '../../../apps/web/src/pages/learn/StudyGradeButton';
import {
  StudyCardTransition,
  type StudyCardTransitionHandle,
} from '../../../apps/web/src/pages/learn/StudyCardTransition';

export type Scene = 'grade' | 'rim';
interface Model {
  active: boolean;
  m: number;
  serial: number;
}
let updateModel: (patch: Partial<Model>) => void;
let departure: StudyCardTransitionHandle | null;

function Harness({ scene, multiplier }: { scene: Scene; multiplier: number }) {
  const [model, setModel] = useState<Model>({
    active: false,
    m: multiplier,
    serial: 0,
  });
  updateModel = (patch) => setModel((current) => ({ ...current, ...patch }));
  let body;
  if (scene === 'grade')
    body = (
      <StudyGradeButton
        grade={true}
        feedback={model.active ? { input: true, serial: model.serial } : undefined}
        m={model.m}
      >
        Yes
      </StudyGradeButton>
    );
  if (scene === 'rim')
    body = (
      <StudyCardTransition
        ref={(value) => {
          departure = value;
        }}
        cardId="probe"
        phase="answer"
        multiplier={model.m}
      >
        <div className="fixture-card">Answer</div>
      </StudyCardTransition>
    );
  return <LazyMotion features={domAnimation}>{body}</LazyMotion>;
}

export function mount(scene: Scene, m = 1) {
  localStorage.setItem('lacuna.motionSpeed', m === 1.4 ? 'slow' : m === 0.6 ? 'fast' : 'normal');
  flushSync(() =>
    createRoot(document.querySelector('#root')!).render(<Harness scene={scene} multiplier={m} />),
  );
}
export function change(patch: Partial<Model>) {
  flushSync(() => updateModel(patch));
}
export function start(scene: Scene) {
  if (scene === 'rim') flushSync(() => departure!.dismiss(true, () => {}));
  else change({ active: true, serial: 1 });
}
export function cancel() {
  flushSync(() => departure?.cancel());
}
