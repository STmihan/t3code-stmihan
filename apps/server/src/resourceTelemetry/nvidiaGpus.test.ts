import { describe, expect, it } from "@effect/vitest";

import { parseNvidiaGpus } from "./nvidiaGpus.ts";

const MiB = 1024 ** 2;

describe("parseNvidiaGpus", () => {
  it("reads every GPU and skips one that shares system memory", () => {
    expect(
      parseNvidiaGpus(
        "20887, 24576, NVIDIA GeForce RTX 3090\r\n[N/A], [N/A], NVIDIA GB10\r\n12, 8192, NVIDIA RTX A2000\r\n",
      ),
    ).toEqual([
      {
        name: "NVIDIA GeForce RTX 3090",
        usedMemoryBytes: 20887 * MiB,
        totalMemoryBytes: 24576 * MiB,
      },
      { name: "NVIDIA RTX A2000", usedMemoryBytes: 12 * MiB, totalMemoryBytes: 8192 * MiB },
    ]);
  });

  it("reports nothing when the driver does not answer", () => {
    expect(
      parseNvidiaGpus("NVIDIA-SMI has failed because it couldn't communicate with the driver.\n"),
    ).toEqual([]);
  });
});
