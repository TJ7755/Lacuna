import { PillToggleGroup } from '../cards/PillToggleGroup';
import { Select } from '../ui/Select';
// Region list and detail pane for the occlusion editor (Task 10, D1 adapted —
// the occlusion editor source): role chips, inline pairing, and a detail pane for
// role/answer text/back note. Region names default to "Box 1…n" (labels) and
// "Region 1…n" (features) so the list stays navigable without typing.

import { useLayoutEffect, useRef } from 'react';
import { CloseIcon } from '../ui/icons';
import type { OcclusionRegion } from '@lacuna/core/db/types';

/** Number display names within each role. These names are never persisted. */
function occlusionRegionNames(regions: OcclusionRegion[]): Map<string, string> {
  const names = new Map<string, string>();
  let labelIndex = 0;
  let featureIndex = 0;
  for (const region of regions) {
    if (region.role === 'label') {
      labelIndex += 1;
      names.set(region.id, `Box ${labelIndex}`);
    } else {
      featureIndex += 1;
      names.set(region.id, `Region ${featureIndex}`);
    }
  }
  return names;
}

interface OcclusionRegionPaneProps {
  regions: OcclusionRegion[];
  selectedRegionId: string | null;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
  onUpdate: (id: string, patch: Partial<OcclusionRegion>) => void;
  /** Takes focus when the last region is deleted, so it never falls to the page. */
  onEmptied: () => void;
}

export function OcclusionRegionPane({
  regions,
  selectedRegionId,
  onSelect,
  onDelete,
  onUpdate,
  onEmptied,
}: OcclusionRegionPaneProps) {
  const names = occlusionRegionNames(regions);
  const selected = regions.find((r) => r.id === selectedRegionId) ?? null;
  const labelRegions = regions.filter((r) => r.role === 'label');
  const listRef = useRef<HTMLUListElement>(null);
  const deletedIndex = useRef<number | null>(null);

  // A deleted region's button unmounts with it, so focus moves to the region that
  // took its place, else the one before, else back to the canvas.
  useLayoutEffect(() => {
    const index = deletedIndex.current;
    if (index === null) return;
    deletedIndex.current = null;
    const buttons = listRef.current?.querySelectorAll<HTMLElement>('[data-region-delete]');
    const next = buttons?.[Math.min(index, buttons.length - 1)];
    if (next) next.focus();
    else onEmptied();
  }, [regions, onEmptied]);

  return (
    <div className="occlusion-regions">
      <div className="sheet-line">
        <h2>Regions</h2>
        <span className="sheet-count">{regions.length || ''}</span>
      </div>

      {regions.length === 0 ? (
        <p className="sheet-empty">Draw a box on the diagram to add a region.</p>
      ) : (
        <ul ref={listRef} className="occlusion-list">
          {regions.map((region, index) => {
            const name = names.get(region.id)!;
            const pairedName = region.pairedRegionId ? names.get(region.pairedRegionId) : undefined;
            const current = region.id === selectedRegionId;
            return (
              <li key={region.id}>
                <button type="button" onClick={() => onSelect(region.id)} aria-current={current}>
                  <span className="occlusion-role">
                    {region.role === 'label' ? 'Label' : 'Feature'}
                  </span>
                  <span className="min-w-0 flex-1 truncate">
                    {name}
                    {pairedName ? ` → ${pairedName}` : ''}
                  </span>
                </button>
                <button
                  type="button"
                  data-region-delete=""
                  onClick={() => {
                    deletedIndex.current = index;
                    onDelete(region.id);
                  }}
                  aria-label={`Delete ${name}`}
                  className="hit-target shrink-0 rounded-full p-1.5 text-ink-faint transition-colors hover:bg-negative/10 hover:text-negative"
                >
                  <CloseIcon width={14} height={14} />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {selected && (
        <div className="occlusion-detail">
          <PillToggleGroup
            label="Role"
            value={selected.role}
            onChange={(role) =>
              onUpdate(
                selected.id,
                role === 'label' ? { role, pairedRegionId: undefined } : { role },
              )
            }
            options={[
              { value: 'label', label: 'Label box' },
              { value: 'feature', label: 'Feature' },
            ]}
            size="sm"
          />

          {selected.role === 'feature' && (
            <label>
              <span>Paired label</span>
              <Select
                value={selected.pairedRegionId ?? ''}
                onChange={(e) =>
                  onUpdate(selected.id, { pairedRegionId: e.target.value || undefined })
                }
              >
                <option value="">Not paired</option>
                {labelRegions.map((label) => (
                  <option key={label.id} value={label.id}>
                    {names.get(label.id)}
                  </option>
                ))}
              </Select>
            </label>
          )}

          {(selected.role === 'label' || !selected.pairedRegionId) && (
            <label>
              <span>Answer</span>
              <input
                type="text"
                value={selected.answerText ?? ''}
                onChange={(e) => onUpdate(selected.id, { answerText: e.target.value || undefined })}
                placeholder="Only for typed answers"
              />
            </label>
          )}

          <label>
            <span>Note on back</span>
            <input
              type="text"
              value={selected.backNote ?? ''}
              onChange={(e) => onUpdate(selected.id, { backNote: e.target.value || undefined })}
              placeholder="Optional"
            />
          </label>
        </div>
      )}
    </div>
  );
}
