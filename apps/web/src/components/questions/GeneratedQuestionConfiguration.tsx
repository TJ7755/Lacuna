import { inputFrameClassName } from '../ui/Field';
import { Toggle } from '../ui/Toggle';
import { useId, type Ref } from 'react';
import type { GeneratorDescription } from '../../questions/generators/contracts';

interface GeneratedQuestionConfigurationProps {
  ref?: Ref<HTMLElement>;
  generator: GeneratorDescription;
  configuration: Readonly<Record<string, string | number | boolean>>;
  onChange: (configuration: Record<string, string | number | boolean>) => void;
  errors?: Readonly<Record<string, string>>;
}

export function GeneratedQuestionConfiguration({
  ref,
  generator,
  configuration,
  onChange,
  errors = {},
}: GeneratedQuestionConfigurationProps) {
  const id = useId();
  const updateField = (key: string, value: number | boolean) => {
    onChange({ ...configuration, [key]: value });
  };

  return (
    <section ref={ref}>
      <div className="sheet-line">
        <h2>{generator.name}</h2>
      </div>
      <p className="sheet-empty">{generator.summary}</p>
      <div className="sheet-settings">
        {generator.configurationFields.map((field) => {
          const fieldId = `${id}-${field.key}`;
          return field.kind === 'boolean' ? (
            <div key={field.key} data-toggle="">
              <label htmlFor={fieldId}>{field.label}</label>
              <Toggle
                id={fieldId}
                checked={Boolean(configuration[field.key])}
                onChange={(checked) => updateField(field.key, checked)}
                ariaLabel={field.label}
              />
            </div>
          ) : (
            <div key={field.key}>
              <label htmlFor={fieldId}>{field.label}</label>
              <input
                id={fieldId}
                name={field.key}
                type="number"
                min={field.minimum}
                max={field.maximum}
                step="1"
                value={Number(configuration[field.key])}
                onChange={(event) => updateField(field.key, Number(event.target.value))}
                className={`${inputFrameClassName} min-h-11 w-24 text-center tabular-nums aria-[invalid=true]:border-negative`}
                aria-invalid={errors[field.key] ? true : undefined}
                aria-describedby={errors[field.key] ? `${fieldId}-error` : undefined}
              />
              {errors[field.key] && (
                <p id={`${fieldId}-error`} className="w-full text-sm text-negative">
                  {errors[field.key]}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
