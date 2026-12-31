/** The folder of `wira watch`: the ledger, one JSON object on each line, and the state it continues from. */
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, truncateSync, writeSync } from "node:fs";
import { join } from "node:path";
import { WatchError, type WatchedPayment, type WatchState, type WatchStore } from "@wira/core/watch";

export const LEDGER = "payments.jsonl";
const STATE = "state.json";
const LOCK = "lock";

/** Opens the folder for this process alone. `close` gives it back. */
export function openWatchFolder(folder: string): WatchStore & { payments(): WatchedPayment[]; close(): void } {
  mkdirSync(folder, { recursive: true });
  const path = (name: string) => join(folder, name);
  lock(path(LOCK));
  dropCutLine(path(LEDGER));

  const payments = () => {
    const text = existsSync(path(LEDGER)) ? readFileSync(path(LEDGER), "utf8") : "";
    return text.split("\n").filter((line) => line !== "").map((line) => JSON.parse(line) as WatchedPayment);
  };
  return {
    payments,
    state: () => (existsSync(path(STATE)) ? (JSON.parse(readFileSync(path(STATE), "utf8")) as WatchState) : null),
    eventsFrom: (ledger) => new Set(payments().filter((payment) => payment.ledger >= ledger).map(({ event }) => event)),
    append: (added) => write(path(LEDGER), "a", added.map((payment) => `${JSON.stringify(payment)}\n`).join("")),
    save(state) {
      write(path(`${STATE}.new`), "w", `${JSON.stringify(state)}\n`);
      renameSync(path(`${STATE}.new`), path(STATE));
    },
    close: () => rmSync(path(LOCK), { force: true }),
  };
}

/** The text is on disk when this returns. */
function write(file: string, flag: "a" | "w", text: string): void {
  const descriptor = openSync(file, flag);
  try {
    writeSync(descriptor, text);
    fsyncSync(descriptor);
  } finally {
    closeSync(descriptor);
  }
}

/** A process that is killed while it writes can leave part of a line. Its event is read again. */
function dropCutLine(file: string): void {
  if (!existsSync(file)) return;
  const bytes = readFileSync(file);
  const end = bytes.lastIndexOf("\n") + 1;
  if (end < bytes.length) truncateSync(file, end);
}

/** Two processes on one folder would write a payment twice. The lock of a killed process does not count. */
function lock(file: string): void {
  if (existsSync(file)) {
    const pid = Number(readFileSync(file, "utf8"));
    if (pid !== process.pid && isRunning(pid)) throw new WatchError(`Process ${pid} uses this folder. If it is not wira, delete ${file}`);
    rmSync(file, { force: true });
  }
  write(file, "w", String(process.pid));
}

function isRunning(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}
