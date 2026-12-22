"""One bounded observation window; no argv, environment, usernames or paths."""
import json
import math
import os
import time
from pathlib import Path

import psutil as ps

MIB = 1024 ** 2


def optional(fn):
    try:
        return fn()
    except (OSError, ps.Error, AttributeError, NotImplementedError):
        return None


def processes():
    for p in ps.process_iter():
        if p.pid == os.getpid():
            continue
        try:
            # psutil.name() may expand truncated names via the command line.
            name = Path(f'/proc/{p.pid}/comm').read_text(errors='replace').strip()
            p.cpu_percent()
            yield p, name
        except (OSError, ps.Error):
            continue


def temperatures():
    result = []
    for chip, sensors in (optional(lambda: ps.sensors_temperatures()) or {}).items():
        valid = [s for s in sensors if s.current is not None and math.isfinite(s.current)]
        if valid:
            hottest = max(valid, key=lambda s: s.current)
            result.append([f'{chip} {hottest.label}'.strip()[:60], round(hottest.current, 1)])
    return result[:32]


def counters():
    disk = optional(ps.disk_io_counters)
    net = optional(ps.net_io_counters)
    return [disk and disk.read_bytes, disk and disk.write_bytes,
            net and net.bytes_recv, net and net.bytes_sent]


items = list(processes())
start = time.monotonic()
before = counters()
cpu = ps.cpu_percent(interval=.3)
after = counters()
elapsed = time.monotonic() - start
rates = [round((b-a)/MIB/elapsed, 2) if None not in (a, b) and b >= a else None
         for a, b in zip(before, after)]
rows = []
for p, name in items:
    try:
        if p.is_running():
            rows.append(dict(pid=p.pid, name=name, cpu=p.cpu_percent(),
                             rss=round(p.memory_info().rss/MIB, 1)))
    except (OSError, ps.Error):
        continue
ram = ps.virtual_memory()
swap = ps.swap_memory()
root = ps.disk_usage('/')
print(json.dumps(dict(cpu=cpu, cores=ps.cpu_count(), rates=rates, temps=temperatures(),
                      ram=dict(total=ram.total/MIB, available=ram.available/MIB),
                      swap=[swap.used/MIB, swap.total/MIB], disk=[root.used/MIB, root.total/MIB],
                      processes=rows), allow_nan=False))
