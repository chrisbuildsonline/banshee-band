import { describe, expect, it } from 'vitest';
import { layoutGhost } from '../../src/ghosts/layout';
import { createGhostSet } from '../../src/ghosts/life';
import { listItemText } from '../../src/ghosts/text';
import { at } from './helpers/inputs';

// Repeats merge (fix round 1): a knock that goes on is one ghost marked "x2", not a stack of copies.
describe('merged repeats', () => {
  it('repeat bumps the newest ghost: new input, shown again, one more in its count, nothing added', () => {
    const set = createGhostSet(30_000, true);
    set.add(at(-60, { id: 'a' }), 1000);
    set.add(at(60, { id: 'b' }), 2000);
    set.repeat(at(60, { id: 'c' }), 3000);
    const [newest, older] = set.items();
    expect(set.items()).toHaveLength(2);
    expect(newest.count).toBe(2);
    expect(newest.shownAt).toBe(3000);
    expect(newest.input.event.id).toBe('c');
    expect(newest.input.count).toBe(2);
    expect(older.count).toBe(1);
    createGhostSet(8000).repeat(at(0), 1);
  });

  it('says the count in the label and the list, and nothing for one sound', () => {
    expect(layoutGhost({ ...at(-60, { label: 'Knock', urgency: 'medium' }), count: 3 }, { width: 600, height: 400 }).labelText).toBe('Knock · Left · Medium · x3');
    expect(layoutGhost(at(-60, { label: 'Knock', urgency: 'medium' }), { width: 600, height: 400 }).labelText).toBe('Knock · Left · Medium');
    expect(listItemText('knock', 'left', 'medium', 2)).toBe('Knock, left, medium, x2');
    expect(listItemText('knock', 'left', 'medium')).toBe('Knock, left, medium');
  });
});
