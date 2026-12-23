import { useId } from 'react';
import { AppLink as Link } from '../../components/ui/AppLink';
import { AnimatedDisclosure } from '../../components/ui/AnimatedDisclosure';
import { buttonClassName } from '../../components/ui/buttonStyles';
import type { HelpTopic } from './helpTopics';
import { CardTypeExamples, HelpShortcuts, TouchExample } from './HelpExamples';

export function HelpTopicRow({
  topic,
  open,
  onToggle,
  onRevealed,
}: {
  topic: HelpTopic;
  open: boolean;
  onToggle: () => void;
  onRevealed: () => void;
}) {
  const panelId = useId();
  return (
    <section id={topic.id} className="help-topic" data-open={open || undefined}>
      <h3>
        <button
          type="button"
          data-press="none"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={onToggle}
          className="help-question"
        >
          {topic.question}
        </button>
      </h3>
      <div id={panelId}>
        <AnimatedDisclosure open={open} onAnimationComplete={open ? onRevealed : undefined}>
          <div className="help-answer">
            <p>{topic.answer}</p>
            {topic.id === 'keyboard-shortcuts' && <HelpShortcuts />}
            {topic.id === 'touch-gestures' && <TouchExample />}
            {topic.id === 'card-types' && <CardTypeExamples />}
            {topic.action && (
              <Link
                to={topic.action.to}
                className={`help-go ${buttonClassName('secondary', 'sm')}`}
              >
                {topic.action.label}
              </Link>
            )}
          </div>
        </AnimatedDisclosure>
      </div>
    </section>
  );
}
