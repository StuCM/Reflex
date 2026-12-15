/* Every move between screens is a command on one stack, and Back pops it. */

export interface Command<State = unknown> {
  /** What it shows; the root's sub-views (search, devices) stay its own. */
  view: string;
  show(): void;
  key(code: number): boolean;
  keyUp?(code: number): void;
  /** Taken as something is pushed over it, and handed back to restore. */
  save?(): State;
  restore?(state: State | undefined): void;
  /** Tears down what it started, on every route out: covered or popped. */
  leave?(): void;
}

interface Frame {
  command: Command;
  state: unknown;
}

const stack: Frame[] = [];

export function top(): Command | null {
  const frame = stack[stack.length - 1];
  return frame ? frame.command : null;
}

export function push<State>(command: Command<State>): void {
  const under = stack[stack.length - 1];
  if (under) {
    under.state = under.command.save?.();
    under.command.leave?.();
  }
  stack.push({ command: command as Command, state: undefined });
  command.show();
}

/** Pops the top command and restores the one under it; false at the root. */
export function back(): boolean {
  if (stack.length < 2) return false;
  stack.pop()?.command.leave?.();
  const under = stack[stack.length - 1] as Frame;
  under.command.restore?.(under.state);
  return true;
}

/** Back to the root in one move, leaving each command on the way. */
export function home(): void {
  if (stack.length < 2) return;
  while (stack.length > 1) stack.pop()?.command.leave?.();
  const root = stack[0] as Frame;
  root.command.restore?.(root.state);
}

/** Shows the top command again as it stands, after a message covered it. */
export function reveal(): void {
  top()?.restore?.(undefined);
}
