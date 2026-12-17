// "First 3 steps" for new users: worked out from what they have really saved,
// so a step ticks itself off. Pure, so it can be tested with node:test.

export type StepId = "income" | "expense" | "goal";
export type Step = { id: StepId; path: string; done: boolean };

export function firstSteps(counts: { incomes: number; expenses: number; goals: number }) {
  const steps: Step[] = [
    { id: "income", path: "/income", done: counts.incomes > 0 },
    { id: "expense", path: "/expenses", done: counts.expenses > 0 },
    { id: "goal", path: "/savings", done: counts.goals > 0 },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  return { steps, doneCount, allDone: doneCount === steps.length, next: steps.find((s) => !s.done) ?? null };
}
