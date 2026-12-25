import { LazyMotion } from 'motion/react';
import { LandingTransition } from './LandingTransition';
import type { LandingTransitionDetail } from './landingTransitionEvents';
import landingMotionFeatures from '../../landingMotionFeatures';

export default function LandingTransitionOverlay({
  initialDetail,
}: {
  initialDetail: LandingTransitionDetail;
}) {
  return (
    <LazyMotion features={landingMotionFeatures}>
      <LandingTransition initialDetail={initialDetail} />
    </LazyMotion>
  );
}
