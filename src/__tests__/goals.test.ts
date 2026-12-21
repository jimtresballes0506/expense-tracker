import { describeGoal, goalProgress, goalSaved, goalStatus, sortGoals, type Goal } from '../goals';

const goal = (changes: Partial<Goal> & { saved?: number[] } = {}): Goal => {
  const { saved = [], ...rest } = changes;
  return {
    id: 'g',
    name: 'Emergency fund',
    emoji: '🛡️',
    color: '#0F766E',
    target: 50000,
    deadline: null,
    deposits: saved.map((amount, i) => ({ id: `d${i}`, amount, date: '2026-12-01', note: '', createdAt: i })),
    createdAt: 1,
    ...rest,
  };
};

const today = new Date(2026, 11, 21); // 21 Dec 2026

describe('saved and progress', () => {
  it('adds deposits and subtracts withdrawals, without float noise', () => {
    expect(goalSaved(goal({ saved: [0.1, 0.2, 1000, -300] }))).toBe(700.3);
  });

  it('keeps progress between 0 and 1', () => {
    expect(goalProgress(goal({ saved: [12500] }))).toBe(0.25);
    expect(goalProgress(goal({ saved: [60000] }))).toBe(1);
    expect(goalProgress(goal({ saved: [] }))).toBe(0);
  });
});

describe('goalStatus', () => {
  it('is reached once saved meets the target', () => {
    expect(goalStatus(goal({ saved: [50000] }), today)).toEqual({ kind: 'reached' });
  });

  it('works out what to save per month until the deadline', () => {
    // 20,000 left, 191 days → 7 months (the last one counts in full)
    expect(goalStatus(goal({ saved: [30000], deadline: '2027-06-30' }), today)).toEqual({
      kind: 'on-the-way',
      remaining: 20000,
      perMonth: 2857.15,
      daysLeft: 191,
    });
  });

  it('asks for the full remainder when the deadline is under a month away', () => {
    expect(goalStatus(goal({ saved: [45000], deadline: '2026-12-31' }), today)).toMatchObject({ perMonth: 5000, daysLeft: 10 });
  });

  it('knows when a deadline has passed and when there is none', () => {
    expect(goalStatus(goal({ saved: [1000], deadline: '2026-12-20' }), today)).toEqual({ kind: 'overdue', remaining: 49000 });
    expect(goalStatus(goal({ saved: [1000] }), today)).toEqual({ kind: 'no-deadline', remaining: 49000 });
  });
});

describe('describeGoal', () => {
  it('reads naturally for each status', () => {
    expect(describeGoal(goal({ saved: [30000], deadline: '2027-06-30' }), '₱', today)).toBe(
      'Save ₱2,857.15 a month to reach it by Jun 30, 2027',
    );
    expect(describeGoal(goal({ saved: [45000], deadline: '2026-12-31' }), '₱', today)).toBe('₱5,000.00 to go · 10 days left');
    expect(describeGoal(goal({ saved: [45000], deadline: '2026-12-21' }), '₱', today)).toBe('₱5,000.00 to go · due today');
    expect(describeGoal(goal({ saved: [1000], deadline: '2026-12-20' }), '₱', today)).toBe('Deadline passed · ₱49,000.00 to go');
    expect(describeGoal(goal({ saved: [1000] }), '₱', today)).toBe('₱49,000.00 to go');
    expect(describeGoal(goal({ saved: [50000] }), '₱', today)).toBe('Goal reached 🎉');
  });
});

describe('sortGoals', () => {
  it('shows unfinished goals by deadline, then ones without, and reached goals last', () => {
    const list = [
      goal({ id: 'done', saved: [50000], deadline: '2026-12-25' }),
      goal({ id: 'open', createdAt: 5 }),
      goal({ id: 'later', deadline: '2027-08-01' }),
      goal({ id: 'soon', deadline: '2027-02-01' }),
    ];
    expect(sortGoals(list).map((g) => g.id)).toEqual(['soon', 'later', 'open', 'done']);
  });
});
