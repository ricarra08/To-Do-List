import { describe, expect, it } from 'vitest';
import { buildTask } from '../../test/task-handlers';
import {
  changedElsewhere,
  editDraft,
  isBehind,
  rebaseDraft,
  shownValues,
  unsavedEdits,
} from './task-draft';

const task = buildTask('Buy milk', { description: 'Two litres', priority: 'low', version: 3 });
const newer = { ...task, description: 'Three litres', version: 4 };

describe('editDraft', () => {
  it('starts a draft against the copy on screen', () => {
    expect(editDraft(null, task, { title: 'Buy oat milk' })).toEqual({
      base: task,
      edits: { title: 'Buy oat milk' },
    });
  });

  it('drops an edit that is typed back, and the draft with its last edit', () => {
    const both = editDraft(editDraft(null, task, { title: 'Buy oat milk' }), task, {
      completed: true,
    });

    const one = editDraft(both, task, { title: 'Buy milk' });

    expect(one).toEqual({ base: task, edits: { completed: true } });
    expect(editDraft(one, task, { completed: false })).toBeNull();
  });

  it('stays on the copy it started from when a newer one arrives', () => {
    const draft = editDraft(null, task, { title: 'Buy oat milk' });

    expect(editDraft(draft, newer, { priority: 'high' })).toEqual({
      base: task,
      edits: { title: 'Buy oat milk', priority: 'high' },
    });
  });
});

describe('shownValues', () => {
  it('shows the latest copy while nothing is edited', () => {
    expect(shownValues(null, newer)).toEqual({
      title: 'Buy milk',
      description: 'Three litres',
      priority: 'low',
      completed: false,
    });
  });

  it('shows the edits over the copy the draft started from, not over a newer one', () => {
    const draft = editDraft(null, task, { title: 'Buy oat milk' });

    expect(shownValues(draft, newer)).toEqual({
      title: 'Buy oat milk',
      description: 'Two litres',
      priority: 'low',
      completed: false,
    });
  });
});

describe('unsavedEdits', () => {
  it('holds the edited fields, and nothing without a draft', () => {
    const draft = editDraft(null, task, { completed: true, description: '' });

    expect(unsavedEdits(draft, task)).toEqual({ description: '', completed: true });
    expect(unsavedEdits(null, task)).toEqual({});
  });

  it('keeps a title as typed but does not count spaces at its ends as a change', () => {
    const draft = editDraft(null, task, { title: ' Buy milk ' });

    expect(shownValues(draft, task).title).toBe(' Buy milk ');
    expect(unsavedEdits(draft, task)).toEqual({});
  });

  it('is empty once the latest copy holds the edited values', () => {
    const draft = editDraft(null, task, { title: 'Buy oat milk' });

    expect(unsavedEdits(draft, { ...task, title: 'Buy oat milk', version: 4 })).toEqual({});
  });
});

describe('isBehind', () => {
  it('is true when there are unsaved edits and the latest copy has another version', () => {
    const draft = editDraft(null, task, { title: 'Buy oat milk' });

    expect(isBehind(draft, newer)).toBe(true);
    expect(isBehind(draft, task)).toBe(false);
  });

  it('is false when nothing is unsaved, whatever the version', () => {
    const draft = editDraft(null, task, { title: 'Buy oat milk' });

    expect(isBehind(draft, { ...newer, title: 'Buy oat milk' })).toBe(false);
    expect(isBehind(null, newer)).toBe(false);
  });
});

describe('changedElsewhere', () => {
  it('names the fields whose value moved since the draft started', () => {
    const draft = editDraft(null, task, { title: 'Buy oat milk' });

    expect(changedElsewhere(draft, { ...newer, completed: true })).toEqual([
      'description',
      'completed',
    ]);
    expect(changedElsewhere(draft, { ...task, version: 5 })).toEqual([]);
  });
});

describe('rebaseDraft', () => {
  it('moves the edits onto the latest copy', () => {
    const draft = editDraft(null, task, { title: 'Buy oat milk', priority: 'high' });

    const rebased = rebaseDraft(draft!, newer);

    expect(rebased).toEqual({ base: newer, edits: { title: 'Buy oat milk', priority: 'high' } });
    expect(shownValues(rebased, newer).description).toBe('Three litres');
    expect(isBehind(rebased, newer)).toBe(false);
  });

  it('drops the edits the latest copy already holds, and the draft when none is left', () => {
    const draft = editDraft(null, task, { title: 'Buy oat milk', priority: 'high' });

    expect(rebaseDraft(draft!, { ...newer, priority: 'high' })).toEqual({
      base: { ...newer, priority: 'high' },
      edits: { title: 'Buy oat milk' },
    });
    expect(rebaseDraft(draft!, { ...newer, title: 'Buy oat milk', priority: 'high' })).toBeNull();
  });
});
