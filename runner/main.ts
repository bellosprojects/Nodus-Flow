import { runCli } from "./cli.ts";
import { runHostMode } from "./host-mode.ts";
import { API_VERSION, PROTOCOL_VERSION } from "./protocol.ts";

const RUNNER_VERSION = "0.1.0";

interface Flags {
  plugin?: string;
  "test-props"?: string;
  "test-props-file"?: string;
  "test-ms"?: string;
  host?: string;
  token?: string;
  help?: boolean;
  version?: boolean;
}

function parseFlags(argv: string[]): Flags {
    const out: Record<string, string | boolean> = {};
    for (let i = 0; i < argv.length; i++) {
        const a = argv[i];
        if (!a.startsWith("--")) continue;
        const key = a.slice(2);
        const next = argv[i + 1];
        if (next !== undefined && !next.startsWith("--")) {
            out[key] = next;
            i++;
        } else {
            out[key] = true;
        }
    }
    return out as Flags;
}

const HELP = `
plugin-runner v${RUNNER_VERSION} (protocol ${PROTOCOL_VERSION}, api ${API_VERSION})

Usage:
  plugin-runner --plugin <dir> [--test-props <json>] [--test-ms <ms>]
  plugin-runner --plugin <dir> --host-socket <path>

Options:
  --plugin <dir>            Directory containing manifest.json
  --test-props <json>       Props object passed to onLoad (CLI mode)
  --test-props-file <path>  Read props JSON from file (CLI mode)
  --test-ms <ms>            How long to run before destroy (CLI mode, default 2000)
  --host <host:port>        IPC mode
  --help                    Show this help
  --version                 Print version
`.trim();

if (import.meta.main) {
  const flags = parseFlags(Deno.args);

  if(flags.help || Deno.args.length === 0) {
    console.log(HELP);
    Deno.exit(0);
  }

  if (flags.version) {
    console.log(`plugin-runner v${RUNNER_VERSION} (protocol ${PROTOCOL_VERSION})`);
    Deno.exit(0);
  }

  if (!flags.plugin) {
    console.error("Error: --plugin <dir> is required");
    Deno.exit(1);
  }

  if(flags.host) {
    if(!flags.token) {
      console.error("--token is required with --host");
      Deno.exit(1);
    }

    await runHostMode({
      pluginDir: flags.plugin,
      host: flags.host,
      token: flags.token
    });

    Deno.exit(0);
  }

  try {
    await runCli({
      pluginDir: flags.plugin,
      testProps: flags['test-props'],
      testPropsFile: flags['test-props-file'],
      testMs: flags['test-ms'] ? parseInt(flags['test-ms'], 10) : 2000
    });
    Deno.exit(0);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[runner] Fatal: ${msg}`);
    if (err instanceof Error && err.stack) console.error(err.stack);
    Deno.exit(1);
  }

}