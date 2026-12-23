// Edits a note's sections as collapsible cards: one open editor per section the author is working on.
'use client';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronUp, GripVertical } from 'lucide-react';
import { paragraphsToDocument } from '@/lib/rich-content';
import {
  emptySection,
  fieldId,
  splitParagraphs,
  type ResearchDraft,
  type SectionDraft,
} from '@/lib/admin/form';
import { flipPositions, playFlip } from '@/lib/motion';
import { RichTextEditor } from './RichTextEditor';
import { Field } from './fields';
import styles from './admin.module.css';

type Issues = Map<string, string[]>;

/**
 * The Sections card of the research editor. Each section is either an open card (heading,
 * rich text and prompts) or a one-line row with Edit, as on the board. Collapsing only hides a
 * section: its fields stay mounted (with `hidden`), so error-summary links keep their targets
 * and each rich-text editor keeps its undo history. Sections with validation issues are always
 * open, so a failed save never hides the field it points to. Several sections may be open.
 */
export function ResearchSections({
  sections,
  setDraft,
  issues,
  resetKey,
  onBusy,
  writingDisabled,
}: {
  sections: SectionDraft[];
  setDraft: React.Dispatch<React.SetStateAction<ResearchDraft>>;
  issues: Issues;
  /** Changes when the author resets edits, so each rich-text editor reloads its saved text. */
  resetKey: number;
  onBusy: (busy: boolean) => void;
  /** Rich text is not a native control, so the editor lock fieldset cannot disable it. */
  writingDisabled: boolean;
}) {
  const [open, setOpen] = useState(() => new Set(sections.slice(0, 1).map((item) => item.key)));
  // Section keys come from a client-side counter, so DOM ids use React's id plus the position:
  // the server and the browser agree on those during hydration.
  const uid = useId();
  const domId = (part: 'toggle' | 'up' | 'down' | 'body', index: number) =>
    `${uid}-section-${part}-${index}`;
  // Focus moves to a control that only exists after the next render (a new heading field, or the
  // arrow of a section that has just moved), so the request waits for the commit.
  const pendingFocus = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!pendingFocus.current) return;
    document.getElementById(pendingFocus.current)?.focus();
    pendingFocus.current = undefined;
  });

  // Sections glide to their new places after a move. `dragged` is the section being dragged and
  // `over` the one it would land on; the arrows remain the keyboard and touch way to reorder.
  const list = useRef<HTMLDivElement>(null);
  const before = useRef<ReturnType<typeof flipPositions> | null>(null);
  const [dragged, setDragged] = useState<number>();
  const [over, setOver] = useState<number>();
  useLayoutEffect(() => {
    if (!before.current) return;
    playFlip(list.current, before.current);
    before.current = null;
  });
  function drop(target: number) {
    const source = dragged;
    setDragged(undefined);
    setOver(undefined);
    if (source === undefined || source === target) return;
    before.current = flipPositions(list.current);
    setDraft((current) => {
      const next = [...current.sections];
      next.splice(target, 0, ...next.splice(source, 1));
      return { ...current, sections: next };
    });
  }

  const hasIssues = (index: number) =>
    [...issues.keys()].some((key) => key.startsWith(`sections.${index}.`));
  const isOpen = (section: SectionDraft, index: number) =>
    open.has(section.key) || hasIssues(index);

  function toggle(key: number) {
    setOpen((current) => {
      const next = new Set(current);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  }
  const updateSection = (index: number, patch: Partial<SectionDraft>) =>
    setDraft((current) => ({
      ...current,
      sections: current.sections.map((section, i) =>
        i === index ? { ...section, ...patch } : section,
      ),
    }));
  function move(index: number, offset: -1 | 1) {
    const target = index + offset;
    // Keep focus on the pressed arrow; at either end it is disabled, so use the other one.
    const atEnd = offset === -1 ? target === 0 : target === sections.length - 1;
    const pressed = offset === -1 ? ('up' as const) : ('down' as const);
    const other = offset === -1 ? ('down' as const) : ('up' as const);
    pendingFocus.current = domId(atEnd ? other : pressed, target);
    before.current = flipPositions(list.current);
    setDraft((current) => {
      const next = [...current.sections];
      [next[index], next[target]] = [next[target], next[index]];
      return { ...current, sections: next };
    });
  }
  function remove(index: number) {
    // The section that takes its place (or the one before it) receives focus.
    pendingFocus.current =
      sections.length > 1 ? domId('toggle', Math.max(0, index - 1)) : undefined;
    setDraft((current) => ({
      ...current,
      sections: current.sections.filter((_, i) => i !== index),
    }));
  }
  function add() {
    const section = emptySection();
    setOpen((current) => new Set(current).add(section.key));
    pendingFocus.current = fieldId(`sections.${sections.length}.heading`);
    setDraft((current) => ({ ...current, sections: [...current.sections, section] }));
  }

  return (
    <fieldset className={styles.fieldset} id="editor-sections">
      <legend className={styles.legend}>Sections</legend>
      <p className={styles.intro}>
        At least one section, each with a heading and rich text. Each heading appears in the
        article’s contents. Drag a section by its handle, or use the arrows, to change the order.
      </p>
      {issues.get('sections') && (
        <p className={styles.error} id="field-sections">
          {issues.get('sections')!.join(' ')}
        </p>
      )}
      <div ref={list} className={styles.reSectionList}>
        {sections.map((section, index) => {
          const expanded = isOpen(section, index);
          const bodyId = domId('body', index);
          const toggleId = domId('toggle', index);
          return (
            <div
              key={section.key}
              className={expanded ? styles.reSectionCard : styles.reSectionRow}
              role="group"
              aria-labelledby={toggleId}
              // Set after hydration: keys come from a counter that differs on the server.
              ref={(node) => {
                if (node) node.dataset.flip = String(section.key);
              }}
              data-dragging={dragged === index || undefined}
              data-over={(over === index && dragged !== index) || undefined}
              onDragOver={(event) => {
                // Only a section drag is a drop here; files and text keep their own handling.
                if (dragged === undefined) return;
                event.preventDefault();
                event.dataTransfer.dropEffect = 'move';
                setOver(index);
              }}
              onDrop={(event) => {
                if (dragged === undefined) return;
                event.preventDefault();
                drop(index);
              }}
            >
              <div className={styles.reSectionHead}>
                {sections.length > 1 && (
                  <span
                    className={styles.reSectionGrip}
                    aria-hidden="true"
                    data-section-grip=""
                    draggable={!writingDisabled}
                    onDragStart={(event) => {
                      event.dataTransfer.effectAllowed = 'move';
                      event.dataTransfer.setData('text/plain', '');
                      const card = event.currentTarget.closest('[role="group"]');
                      if (card) event.dataTransfer.setDragImage(card, 16, 20);
                      setDragged(index);
                    }}
                    onDragEnd={() => {
                      setDragged(undefined);
                      setOver(undefined);
                    }}
                  >
                    <GripVertical size={16} />
                  </span>
                )}
                <button
                  type="button"
                  id={toggleId}
                  className={styles.reSectionToggle}
                  aria-expanded={expanded}
                  aria-controls={bodyId}
                  // A section with issues stays open; collapsing it would hide the problem.
                  aria-disabled={expanded && hasIssues(index) ? true : undefined}
                  onClick={() => {
                    if (!(expanded && hasIssues(index))) toggle(section.key);
                  }}
                >
                  {expanded ? (
                    <>
                      <span>
                        Section {index + 1} of {sections.length}
                      </span>
                      <ChevronUp size={16} aria-hidden="true" />
                    </>
                  ) : (
                    <>
                      <span className={styles.reSectionSummary}>
                        <strong>Section {index + 1}</strong>{' '}
                        <span>{section.heading.trim() || 'Untitled section'}</span>
                      </span>
                      <span className={styles.reEdit}>Edit</span>
                    </>
                  )}
                </button>
                <div className={styles.iconButtons}>
                  <button
                    type="button"
                    id={domId('up', index)}
                    className={styles.iconButton}
                    onClick={() => move(index, -1)}
                    disabled={index === 0}
                    aria-label={`Move section ${index + 1} up`}
                  >
                    <ArrowUp size={16} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    id={domId('down', index)}
                    className={styles.iconButton}
                    onClick={() => move(index, 1)}
                    disabled={index === sections.length - 1}
                    aria-label={`Move section ${index + 1} down`}
                  >
                    <ArrowDown size={16} aria-hidden="true" />
                  </button>
                  {expanded && (
                    <button
                      type="button"
                      className={styles.reSmallButton}
                      onClick={() => remove(index)}
                      disabled={sections.length === 1}
                      aria-label={`Remove section ${index + 1}`}
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
              <div id={bodyId} className={styles.reSectionBody} hidden={!expanded}>
                <Field field={`sections.${index}.heading`} label="Heading" issues={issues}>
                  {(props) => (
                    <input
                      {...props}
                      className={styles.input}
                      value={section.heading}
                      onChange={(event) => updateSection(index, { heading: event.target.value })}
                    />
                  )}
                </Field>
                <Field field={`sections.${index}.paragraphs`} label="Paragraphs" issues={issues}>
                  {(props) => (
                    <RichTextEditor
                      {...props}
                      resetKey={resetKey}
                      label="Paragraphs"
                      value={
                        section.body ?? paragraphsToDocument(splitParagraphs(section.paragraphs))
                      }
                      onChange={(body) => updateSection(index, { body })}
                      onBusy={onBusy}
                      disabled={writingDisabled}
                    />
                  )}
                </Field>
                <Field
                  field={`sections.${index}.prompts`}
                  label="Reflection prompts"
                  optional
                  hint="One prompt per line, shown after the section."
                  issues={issues}
                >
                  {(props) => (
                    <textarea
                      {...props}
                      className={styles.input}
                      rows={2}
                      value={section.prompts}
                      onChange={(event) => updateSection(index, { prompts: event.target.value })}
                    />
                  )}
                </Field>
              </div>
            </div>
          );
        })}
      </div>
      <button type="button" className={styles.addButton} onClick={add}>
        Add a section
      </button>
    </fieldset>
  );
}
