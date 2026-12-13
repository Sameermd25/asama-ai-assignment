// The complete list of things the assistant can do. No tool takes arguments,
// and nothing goes through a shell, so model output can never become a command.
import { execFile } from 'node:child_process';
import { readFile, readdir } from 'node:fs/promises';
import { promisify } from 'node:util';
import * as P from './parsers.js';

const exec = promisify(execFile);

const COMMANDS = {
  lscpu: ['lscpu', []],
  lsblk: ['lsblk', ['-J', '-b', '-d', '-o', 'NAME,SIZE,TYPE,MODEL,ROTA,TRAN']],
  df: ['df', ['-P', '-k']],
  lspci: ['lspci', ['-mm']],
  dmimemory: ['dmidecode', ['-t', 'memory']],
};

export function realSystem() {
  return {
    async run(id) {
      let [cmd, args] = COMMANDS[id];
      // dmidecode needs root. "sudo -n" never prompts: it works only if the narrow rule in the README exists.
      if (id === 'dmimemory' && process.getuid?.() !== 0) [cmd, args] = ['sudo', ['-n', '/usr/sbin/dmidecode', ...args]];
      const { stdout } = await exec(cmd, args, {
        timeout: 5000,
        maxBuffer: 1024 * 1024,
        env: { PATH: '/usr/sbin:/usr/bin:/sbin:/bin', LC_ALL: 'C' },
      });
      return stdout;
    },
    read: (path) => readFile(path, 'utf8'),
    list: (path) => readdir(path),
  };
}

const why = (e) => {
  if (e.code === 'ENOENT') return 'command or file not found on this system';
  if (/password is required|permission denied|not permitted/i.test(e.stderr || e.message)) return 'needs root permission (see README)';
  return 'could not be read';
};

// Returns a value, or an explanation of why it is missing, never a guess.
const attempt = async (fn) => {
  try {
    return (await fn()) ?? { unavailable: 'no data reported' };
  } catch (e) {
    return { unavailable: why(e) };
  }
};

const readOptional = (sys, path) => sys.read(path).then((s) => s.trim() || null, () => null);

export const TOOLS = {
  get_memory: {
    description: 'RAM: installed, free right now, slots, type, speed, board maximum and upgrade options.',
    run: async (sys) => ({
      from_kernel: await attempt(async () => P.parseMeminfo(await sys.read('/proc/meminfo'))),
      from_firmware: await attempt(async () => P.parseDmiMemory(await sys.run('dmimemory'))),
    }),
  },
  get_cpu: {
    description: 'Processor model, cores, threads, architecture, virtualisation.',
    run: (sys) => attempt(async () => P.parseLscpu(await sys.run('lscpu'))),
  },
  get_storage: {
    description: 'Disks (NVMe, SATA SSD, HDD), sizes, and free space per filesystem.',
    run: async (sys) => ({
      disks: await attempt(async () => P.parseLsblk(await sys.run('lsblk'))),
      filesystems: await attempt(async () => P.parseDf(await sys.run('df'))),
    }),
  },
  get_gpu: {
    description: 'Graphics cards. Does not report video memory or driver details.',
    run: (sys) => attempt(async () => {
      const gpus = P.parseLspci(await sys.run('lspci'));
      return gpus.length ? { gpus } : null;
    }),
  },
  get_system: {
    description: 'Laptop vendor and model, BIOS version, Linux distribution and kernel.',
    run: async (sys) => {
      const dmi = (f) => readOptional(sys, `/sys/class/dmi/id/${f}`);
      const os = await readOptional(sys, '/etc/os-release');
      return {
        vendor: await dmi('sys_vendor'),
        model: await dmi('product_name'),
        bios_version: await dmi('bios_version'),
        distro: os?.match(/^PRETTY_NAME="?([^"\n]*)/m)?.[1] ?? null,
        kernel: await readOptional(sys, '/proc/sys/kernel/osrelease'),
      };
    },
  },
  get_battery: {
    description: 'Battery charge, status, health compared with design capacity, cycle count.',
    run: (sys) => attempt(async () => {
      const base = '/sys/class/power_supply';
      const name = (await sys.list(base)).find((n) => n.startsWith('BAT'));
      if (!name) return { unavailable: 'no battery detected' };
      const values = {};
      for (const f of ['capacity', 'status', 'energy_full', 'energy_full_design', 'charge_full', 'charge_full_design', 'cycle_count']) {
        const v = await readOptional(sys, `${base}/${name}/${f}`);
        if (v !== null) values[f] = v;
      }
      return P.parseBattery(values);
    }),
  },
};

export async function runTool(name, sys) {
  if (!Object.hasOwn(TOOLS, name)) return { error: `"${name}" is not an allowed tool` };
  return TOOLS[name].run(sys);
}
