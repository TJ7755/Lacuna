# Heavy dataset performance

Use a fresh disposable profile and stable port.

```sh
PERF_PROFILE_DIR=$(mktemp -d) PERF_PORT=4173 PERF_MODE=quick \
  PERF_RATES=1 PERF_REPETITIONS=5 bun run perf:audit:heavy
node scripts/performance-heavy/summarise.mjs <report.json> ...
node scripts/performance-heavy/trace-summary.mjs <trace.json>
```

Keep traces private and separate from untraced timings. Check profiling and Playwright
overhead before attribution. Inclusive durations overlap.

## Disposable Linux VM

September 2026 baseline used Lima Ubuntu 24.04 ARM64, two CPUs, sparse 24 GiB disk,
2 GiB swap and no mounts. Compare 4 and 8 GiB RAM at `PERF_RATES=1`. Verify with
`free -m`, `swapon --show` and `nproc`. Install Node 20+ and matching Playwright/Chromium.
Copy `dist/` and `artifacts/performance/{fixture.js,run.mjs}`. Run in isolation and stop the VM
for host measurements. This tests memory pressure only. Export reports before removing
the disposable guest and its own temporary files.
