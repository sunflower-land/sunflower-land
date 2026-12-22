/**
 * Just enough of the devtools protocol to open one page in headless Chrome
 * and call functions on it.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import WebSocket from "ws";

const CHROME_PATHS = [
  process.env.CHROME_PATH,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
];

const START_TIMEOUT_MS = 30_000;
const POLL_MS = 100;

interface Reply {
  id?: number;
  method?: string;
  params?: { exceptionDetails?: ExceptionDetails };
  result?: {
    result?: { value?: unknown };
    exceptionDetails?: ExceptionDetails;
  };
  error?: { message: string };
}

interface ExceptionDetails {
  text: string;
  exception?: { description?: string };
}

const explain = (details: ExceptionDetails) =>
  details.exception?.description ?? details.text;

export interface Page {
  /** Runs an expression in the page and returns its (awaited) value. */
  evaluate: <T>(expression: string) => Promise<T>;
  /** Waits for an expression to be truthy. */
  waitFor: (expression: string) => Promise<void>;
  close: () => Promise<void>;
}

export async function openPage(url: string): Promise<Page> {
  const chrome = CHROME_PATHS.find((candidate) => {
    return candidate !== undefined && existsSync(candidate);
  });
  if (!chrome) throw new Error("No Chrome found: set CHROME_PATH.");

  const profile = mkdtempSync(path.join(tmpdir(), "music-chrome-"));
  const child = spawn(chrome, [
    "--headless=new",
    "--mute-audio",
    "--no-first-run",
    "--autoplay-policy=no-user-gesture-required",
    "--remote-debugging-port=0",
    `--user-data-dir=${profile}`,
    "about:blank",
  ]);

  const close = async () => {
    const exited = new Promise((resolve) => child.once("exit", resolve));
    child.kill();
    await exited;
    // Chrome's helpers can still be writing as it exits. A profile left in
    // the temp folder is not worth failing a finished recording for.
    try {
      rmSync(profile, {
        recursive: true,
        force: true,
        maxRetries: 10,
        retryDelay: 200,
      });
    } catch {
      // Left behind for the system to clear.
    }
  };

  try {
    const port = await new Promise<string>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error("Chrome did not start.")),
        START_TIMEOUT_MS,
      );
      let log = "";
      child.once("error", reject);
      child.stderr.on("data", (chunk) => {
        log += String(chunk);
        const found = log.match(/ws:\/\/[^:]+:(\d+)\//)?.[1];
        if (!found) return;
        clearTimeout(timer);
        resolve(found);
      });
    });

    const targets = (await (
      await fetch(`http://127.0.0.1:${port}/json`)
    ).json()) as Array<{ type: string; webSocketDebuggerUrl: string }>;
    const target = targets.find(({ type }) => type === "page");
    if (!target) throw new Error("Chrome opened no page.");

    const socket = new WebSocket(target.webSocketDebuggerUrl, {
      maxPayload: 0,
    });
    await new Promise((resolve, reject) => {
      socket.once("open", resolve);
      socket.once("error", reject);
    });

    const waiting = new Map<number, (reply: Reply) => void>();
    let lastId = 0;

    socket.on("message", (data) => {
      const reply = JSON.parse(String(data)) as Reply;

      if (reply.method === "Runtime.exceptionThrown") {
        const details = reply.params?.exceptionDetails;
        if (details) process.stderr.write(`page: ${explain(details)}\n`);
      }

      if (reply.id === undefined) return;
      waiting.get(reply.id)?.(reply);
      waiting.delete(reply.id);
    });

    const send = (method: string, params: object = {}) =>
      new Promise<Reply>((resolve, reject) => {
        const id = ++lastId;
        waiting.set(id, (reply) =>
          reply.error ? reject(new Error(reply.error.message)) : resolve(reply),
        );
        socket.send(JSON.stringify({ id, method, params }));
      });

    const evaluate = async <T>(expression: string) => {
      const { result } = await send("Runtime.evaluate", {
        expression,
        awaitPromise: true,
        returnByValue: true,
      });
      if (result?.exceptionDetails) {
        throw new Error(explain(result.exceptionDetails));
      }
      return result?.result?.value as T;
    };

    const waitFor = async (expression: string) => {
      const deadline = Date.now() + START_TIMEOUT_MS;
      while (!(await evaluate<boolean>(`Boolean(${expression})`))) {
        if (Date.now() > deadline) {
          throw new Error(`Timed out waiting for ${expression}`);
        }
        await new Promise((resolve) => setTimeout(resolve, POLL_MS));
      }
    };

    await send("Runtime.enable");
    await send("Page.enable");
    await send("Page.navigate", { url });

    return { evaluate, waitFor, close };
  } catch (error) {
    await close();
    throw error;
  }
}
