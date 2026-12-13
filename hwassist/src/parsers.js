// Pure functions: command output in, small structured objects out.
// Only named fields are copied, so serial numbers and UUIDs never reach the model.

export const gib = (bytes) => Math.round((bytes / 1024 ** 3) * 10) / 10;

const keyValues = (text) =>
  Object.fromEntries(
    text.split('\n').filter((l) => l.includes(':')).map((l) => {
      const i = l.indexOf(':');
      return [l.slice(0, i).trim(), l.slice(i + 1).trim()];
    }),
  );

const toGB = (s = '') => {
  const m = s.match(/^(\d+)\s*(MB|GB|TB)$/);
  return m ? Number(m[1]) * { MB: 1 / 1024, GB: 1, TB: 1024 }[m[2]] : null;
};

export function parseMeminfo(text) {
  const kv = keyValues(text);
  const bytes = (k) => (kv[k] ? parseInt(kv[k], 10) * 1024 : null);
  return { usable_gib: gib(bytes('MemTotal')), available_gib: gib(bytes('MemAvailable')) };
}

export function parseDmiMemory(text) {
  const blocks = text.split(/\n\s*\n/);
  const title = (b) => b.split('\n').map((l) => l.trim());
  const arrays = blocks.filter((b) => title(b).includes('Physical Memory Array')).map(keyValues);
  const slots = blocks
    .filter((b) => title(b).includes('Memory Device'))
    .map(keyValues)
    .map((d) => ({
      slot: d.Locator,
      size_gb: toGB(d.Size),
      type: d.Type,
      speed: d.Speed,
      form_factor: d['Form Factor'],
      empty: d.Size === 'No Module Installed',
    }));
  if (!slots.length) return null;

  const max = arrays.reduce((sum, a) => sum + (toGB(a['Maximum Capacity']) || 0), 0) || null;
  const installed = slots.reduce((sum, s) => sum + (s.size_gb || 0), 0);
  const soldered = slots.some((s) => !s.empty && /row of chips|chip|die/i.test(s.form_factor || ''));
  // Arithmetic is done here, not by the model.
  return {
    installed_gb: installed,
    board_maximum_gb: max,
    total_slots: slots.length,
    free_slots: slots.filter((s) => s.empty).length,
    can_add_up_to_gb: max ? Math.max(0, max - installed) : null,
    estimated_max_per_slot_gb: max ? max / slots.length : null,
    possibly_soldered: soldered,
    slots,
    caveat: 'Board limits come from firmware tables and can be wrong. Check the laptop manual before buying RAM.',
  };
}

export function parseLscpu(text) {
  const kv = keyValues(text);
  const num = (k) => (Number.isFinite(Number(kv[k])) && kv[k] !== undefined ? Number(kv[k]) : null);
  const perSocket = num('Core(s) per socket');
  const sockets = num('Socket(s)');
  return {
    model: kv['Model name'] ?? null,
    architecture: kv.Architecture ?? null,
    physical_cores: perSocket && sockets ? perSocket * sockets : null,
    logical_cpus: num('CPU(s)'),
    threads_per_core: num('Thread(s) per core'),
    virtualization: kv.Virtualization ?? null,
    running_under_hypervisor: kv['Hypervisor vendor'] ?? null,
  };
}

export function parseLsblk(json) {
  return JSON.parse(json).blockdevices
    .filter((d) => d.type === 'disk' && !/^(loop|ram|zram)/.test(d.name))
    .map((d) => {
      const rotational = d.rota === true || d.rota === '1';
      let kind = 'unknown';
      if (d.tran === 'nvme' || d.name.startsWith('nvme')) kind = 'NVMe SSD';
      else if (d.tran === 'usb') kind = 'USB drive';
      else if (d.tran === 'sata') kind = rotational ? 'SATA hard disk' : 'SATA SSD';
      return { name: d.name, model: d.model?.trim() || null, size_gib: gib(Number(d.size)), kind };
    });
}

export function parseDf(text) {
  return text.trim().split('\n').slice(1).map((l) => l.split(/\s+/))
    .filter((c) => c[0].startsWith('/dev/') && !c[0].startsWith('/dev/loop'))
    .map((c) => ({ mounted_on: c.slice(5).join(' '), size_gib: gib(c[1] * 1024), free_gib: gib(c[3] * 1024) }));
}

export function parseLspci(text) {
  return text.split('\n')
    .map((l) => [...l.matchAll(/"([^"]*)"/g)].map((m) => m[1]))
    .filter(([cls]) => /VGA|3D controller|Display controller/i.test(cls || ''))
    .map(([cls, vendor, device]) => ({ class: cls, vendor, device }));
}

export function parseBattery(v) {
  const full = Number(v.energy_full ?? v.charge_full);
  const design = Number(v.energy_full_design ?? v.charge_full_design);
  return {
    charge_percent: v.capacity ? Number(v.capacity) : null,
    status: v.status ?? null,
    health_percent: full && design ? Math.round((full / design) * 100) : null,
    cycle_count: Number(v.cycle_count) > 0 ? Number(v.cycle_count) : null,
  };
}
