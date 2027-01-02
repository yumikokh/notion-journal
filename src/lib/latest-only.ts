/**
 * For work that can't keep up with its input, such as a preview under a
 * slider: runs one at a time, and of what comes in meanwhile keeps the last.
 */
export function latestOnly<Input>(run: (input: Input) => Promise<void>): (input: Input) => void {
  let running = false;
  let waiting: { input: Input } | null = null;

  const start = async (input: Input) => {
    running = true;
    let next: { input: Input } | null = { input };
    while (next) {
      const { input: current } = next;
      waiting = null;
      // One that fails must not hold up the ones after it.
      await run(current).catch(() => {});
      next = waiting;
    }
    running = false;
  };

  return (input) => {
    if (running) waiting = { input };
    else void start(input);
  };
}
