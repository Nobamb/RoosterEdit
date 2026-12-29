/**
 * Decide how a TTS command is started.
 *
 * The `npx` HyperFrames command runs the installed CLI with Node on every
 * platform, so generation uses the same binary that detection found.
 *
 * On Windows, `.cmd`/`.bat` shims such as `npx.cmd` only run through cmd.exe,
 * which reads the arguments again as a command line. A narration line with
 * quotes and `&` could then run another command, so any other shim is refused.
 *
 * Pure: no filesystem access and no child processes.
 */

const SHIM = /\.(cmd|bat)$|^(npm|npx|pnpm|yarn)$/i;

/**
 * @param {string} command Command from the TTS descriptor.
 * @param {string[]} args Arguments, including the narration text.
 * @param {{ hyperFramesBin?: string|null, platform?: NodeJS.Platform, execPath?: string }} [options]
 * @returns {{ command: string, args: string[] } | { error: string }}
 */
export function resolveTtsSpawn(command, args, options = {}) {
  const platform = options.platform || process.platform;
  const isHyperFrames = command === "npx" && args[0] === "--no-install" && args[1] === "hyperframes";

  if (isHyperFrames && options.hyperFramesBin) {
    return {
      command: options.execPath || process.execPath,
      args: [options.hyperFramesBin, ...args.slice(2)],
    };
  }

  if (platform !== "win32" || !SHIM.test(String(command))) {
    return { command, args };
  }

  if (isHyperFrames) {
    return { error: "HyperFrames not found. Install it, or set ROOSTER_HYPERFRAMES_BIN to its folder." };
  }

  return {
    error: `Refusing to pass narration text to "${command}": it runs through cmd.exe. Use an .exe as the TTS command.`,
  };
}
