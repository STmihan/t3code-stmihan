import type { HostGpuSnapshot } from "@t3tools/contracts/resourceTelemetry";
import * as HostProcess from "@t3tools/shared/HostProcess";
import { windowsSystem32Path } from "@t3tools/shared/windowsSystem";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as ChildProcess from "effect/process/ChildProcess";
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner";

const NVIDIA_SMI_TIMEOUT = Duration.seconds(2);
const LINUX_DRIVER_FILE = "/proc/driver/nvidia/version";
const MiB = 1024 ** 2;

/** Skips GPUs that share system memory: they report `[N/A]` instead of dedicated memory. */
export function parseNvidiaGpus(output: string): ReadonlyArray<HostGpuSnapshot> {
  return output.split(/\r?\n/).flatMap((line) => {
    const match = /^(\d+), (\d+), (.+)$/.exec(line.trim());
    if (!match) return [];
    const totalBytes = Number(match[2]) * MiB;
    if (totalBytes <= 0) return [];
    return [
      {
        name: match[3]!,
        usedMemoryBytes: Math.min(totalBytes, Number(match[1]) * MiB),
        totalMemoryBytes: totalBytes,
      },
    ];
  });
}

/** Dedicated memory of the host's NVIDIA GPUs; empty without the driver or when it does not answer. */
export const readNvidiaGpus = Effect.fn("resourceTelemetry.readNvidiaGpus")(function* () {
  const platform = yield* HostProcess.Platform;
  if (platform !== "win32" && platform !== "linux") return [];
  const fs = yield* FileSystem.FileSystem;
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const command =
    platform === "win32"
      ? windowsSystem32Path(yield* HostProcess.Environment, "nvidia-smi.exe")
      : "nvidia-smi";
  // Hosts without the driver must not pay for a failed spawn on every sample.
  const driverFile = platform === "win32" ? command : LINUX_DRIVER_FILE;
  if (!(yield* fs.exists(driverFile).pipe(Effect.orElseSucceed(() => false)))) return [];
  const output = yield* spawner
    .string(
      ChildProcess.make(
        command,
        ["--query-gpu=memory.used,memory.total,name", "--format=csv,noheader,nounits"],
        { stdin: "ignore", stderr: "ignore" },
      ),
    )
    .pipe(
      Effect.timeout(NVIDIA_SMI_TIMEOUT),
      Effect.orElseSucceed(() => ""),
    );
  return parseNvidiaGpus(output);
});
