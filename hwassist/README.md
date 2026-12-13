# hwassist: a hardware Q&A assistant for Linux laptops (Problem 2)

A command-line chat that answers questions from real system data, not from the model's memory.

## Run
Needs Node.js 20.12 or newer. No packages to install.

```
cp .env.example .env     # add your Gemini key, or set LLM=none
npm start                # on Linux
npm run demo             # any system, made-up sample machine
npm test
```

Try: `How much RAM do I have?`, `Can I add more?`, `Is my SSD NVMe?`, `and what about the GPU?`

## How it works
question -> model picks tools -> fixed read-only commands run -> parsers make JSON -> model answers from that JSON

| Tool | Source |
| --- | --- |
| get_memory | /proc/meminfo, dmidecode -t memory |
| get_cpu | lscpu |
| get_storage | lsblk, df |
| get_gpu | lspci |
| get_system | /sys/class/dmi/id, /etc/os-release |
| get_battery | /sys/class/power_supply |

## Safety
- Tools take no arguments, and commands run without a shell, so model or user text can never become a command.
- Unknown tool names are refused. Commands have a 5 second timeout and a fixed PATH.
- Parsers copy only named fields, so serial numbers and UUIDs are not sent to the model.

## Permissions
Do not run the whole app as root. To read RAM slots, allow exactly one command. Run `sudo visudo -f /etc/sudoers.d/hwassist` and add, with your username:

```
youruser ALL=(root) NOPASSWD: /usr/sbin/dmidecode -t memory
```

Without it the assistant still reports usable RAM and says slot details need root.

## Accuracy
- Slot and upgrade arithmetic is done in code.
- Missing data is returned as "unavailable" with a reason.
- Firmware limits can be wrong and RAM may be soldered, so answers carry a caveat.
- The model can still misstate facts; `LLM=none` shows the raw data.

## Portability
Missing commands (lspci and dmidecode are not on every distro) are reported per tool. In WSL or a virtual machine you see virtual hardware.

## Privacy
Gemini mode sends questions and hardware facts to Google. `LLM=ollama` keeps everything local (install Ollama and pull a model that supports tools, about 2 GB). `LLM=none` uses no model.

## Testing status
Unit tests cover parsing, refusals, missing permissions and the tool loop with a fake model. The Ollama mode has not been run. Test on your own hardware before relying on it.
Gemini mode was run on Windows with sample data (--demo). Not yet verified on physical Linux hardware.