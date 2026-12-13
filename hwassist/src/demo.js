// Made-up sample machine, so the chat can be shown on a computer without Linux.
const commands = {
  lscpu: `Architecture: x86_64
CPU(s): 12
Model name: Sample 6-core laptop processor
Thread(s) per core: 2
Core(s) per socket: 6
Socket(s): 1
Virtualization: VT-x`,
  lsblk: JSON.stringify({ blockdevices: [{ name: 'nvme0n1', size: 512110190592, type: 'disk', model: 'Sample NVMe 512GB', rota: false, tran: 'nvme' }] }),
  df: `Filesystem 1024-blocks Used Available Capacity Mounted on
/dev/nvme0n1p2 490000000 120000000 345000000 26% /`,
  lspci: `00:02.0 "VGA compatible controller" "Sample Vendor" "Integrated Graphics" "" ""`,
  dmimemory: `Handle 0x0040, DMI type 16, 23 bytes
Physical Memory Array
\tMaximum Capacity: 64 GB
\tNumber Of Devices: 2

Handle 0x0041, DMI type 17, 92 bytes
Memory Device
\tSize: 16 GB
\tForm Factor: SODIMM
\tLocator: DIMM A
\tType: DDR4
\tSpeed: 3200 MT/s
\tVolatile Size: 16 GB

Handle 0x0042, DMI type 17, 92 bytes
Memory Device
\tSize: No Module Installed
\tForm Factor: Unknown
\tLocator: DIMM B
\tType: Unknown`,
};
const files = {
  '/proc/meminfo': 'MemTotal: 16150000 kB\nMemAvailable: 9400000 kB',
  '/etc/os-release': 'PRETTY_NAME="Sample Linux (demo)"',
  '/proc/sys/kernel/osrelease': '6.8.0-demo',
  '/sys/class/dmi/id/sys_vendor': 'Sample Vendor',
  '/sys/class/dmi/id/product_name': 'Demo Laptop',
  '/sys/class/power_supply/BAT0/capacity': '76',
  '/sys/class/power_supply/BAT0/status': 'Discharging',
  '/sys/class/power_supply/BAT0/energy_full': '45000000',
  '/sys/class/power_supply/BAT0/energy_full_design': '56000000',
};
const missing = () => Object.assign(new Error('missing'), { code: 'ENOENT' });

export const demoSystem = () => ({
  run: async (id) => commands[id],
  read: async (path) => { if (!(path in files)) throw missing(); return files[path]; },
  list: async () => ['BAT0'],
});
