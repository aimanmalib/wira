export const ExitCode = { ok: 0, differs: 1, named: 1, refuses: 1, input: 2, unreachable: 3 } as const;

/** The command line itself is wrong; the usage text is printed with the message. */
export class UsageError extends Error {
  override readonly name = "UsageError";
}
