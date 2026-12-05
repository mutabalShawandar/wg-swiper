#!/usr/bin/env node
// Cross-platform wrapper for `supabase start` that defaults to the
// loopback-only docker network described in docs/local-dev.md
// ("Loopback-only network"), creating the network first if it doesn't
// exist yet. A shell one-liner can't do this the same way on Windows
// (PowerShell/cmd) and macOS/Linux (POSIX shells), so this is Node instead.
//
// Caveat (verified 2026-12-05 on Windows, Docker Desktop 28.3.3, WSL2
// backend): this network restricts IPv4 traffic inside the Docker VM, but
// Docker Desktop's Windows-side port-forwarder does not consult the
// network's `host_binding_ipv4` option. Published ports still end up
// listening on the Windows host's 0.0.0.0 (all IPv4 interfaces) AND the
// IPv6 wildcard `::` regardless. See docs/local-dev.md for details and the
// recommended firewall-based mitigation. This script is still worth running
// (it's the right behaviour on Linux/macOS, and it's a no-op in the way of
// future fixes), but on Windows it is defense-in-depth, not a guarantee.
'use strict';

const { spawnSync } = require('node:child_process');

const NETWORK = 'local-network';
const isWindows = process.platform === 'win32';

function run(cmd, args, opts = {}) {
  return spawnSync(cmd, args, { stdio: 'inherit', shell: isWindows, ...opts });
}

function networkExists() {
  const result = spawnSync('docker', ['network', 'inspect', NETWORK], {
    stdio: 'ignore',
    shell: isWindows,
  });
  return result.status === 0;
}

function main() {
  if (!networkExists()) {
    console.log(`[db:start] creating docker network "${NETWORK}" (loopback-only; see docs/local-dev.md)`);
    const create = run('docker', [
      'network',
      'create',
      '-o',
      'com.docker.network.bridge.host_binding_ipv4=127.0.0.1',
      NETWORK,
    ]);
    if (create.status !== 0) {
      process.exit(create.status ?? 1);
    }
  }

  const start = run('npx', ['supabase', 'start', '--network-id', NETWORK]);
  // spawnSync returns status: null if npx never spawned at all (e.g. not on PATH) --
  // treat that as failure, not success.
  process.exit(start.status ?? 1);
}

main();
