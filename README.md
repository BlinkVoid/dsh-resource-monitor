# DSH Resource Monitor

See how much GPU memory is free without leaving a DeepSeek Harness conversation. Click the status line under the composer or open **Resources** in the left menu to inspect the host, then sort processes by CPU, resident memory or NVIDIA compute memory.

![Resources below the chat composer showing 0% GPU usage, 13.8 GiB VRAM free, 2% CPU usage and 18% RAM usage](docs/resource-strip.png)

On mobile, the dashboard shows the DSH host’s resources, not the phone’s.

<img src="docs/dashboard-mobile.png" width="380" alt="Mobile Resources dashboard showing GPU load, VRAM, temperature, host memory, storage and recent GPU and CPU activity">

## Install from source

Use a trusted single-owner Linux host with DSH Web **0.2.2-rc.5** and Node.js 24. Other DSH versions are untested. The host needs procfs and system Python 3 with psutil. On Debian or Ubuntu, install `python3-psutil` with your package manager. Verify the same interpreter the plugin uses:

```sh
/usr/bin/python3 -I -c 'import psutil; print(psutil.__version__)'
```

For NVIDIA metrics, `/usr/bin/nvidia-smi` must work on the DSH host. Without it, host monitoring still works. No npm dependencies, additional server or model are needed.

1. Clone or download this repository and keep it in a stable directory.
2. In the DSH left menu, choose **Plugins → Add plugin** and select the repository root. Avoid installing another copy of the same monitor alongside it.
3. Open **Resources**. If the entry is missing, refresh the Web page. Disable or remove the bundle in **Plugins** before deleting the checkout.

## What the readings mean

- Visible views share a poll every five seconds. Hidden tabs pause. Charts show the last 30 samples, not continuous history. Failed updates label the last successful values.
- The strip and GPU chart use the first card. The panel lists all reported cards. Warning thresholds: 85 °C GPU temperature, 90% VRAM or 90% RAM usage. These are indicators, not hardware safety limits.
- CPU and I/O rates use a short observation window. One logical core is 100% in the process table. RSS may double-count shared memory. Disk capacity is for `/`; I/O counters cover the host. Temperatures show the hottest reading per sensor group.
- More than 512 processes? Only a subset ranked by CPU, RAM and VRAM is transferred. Filtering searches that subset. GPU memory covers compute processes summed by PID across cards, not all graphics allocations. A dash means unknown, not zero.

## Privacy and limitations

The existing DSH connection serves `GET /api/dsh-resources/snapshot`. Treat every connected user with access to this route as able to see host metrics, process IDs and kernel process names, including those of other users. Process names are application-controlled and may be sensitive. Do not enable on shared or exposed hosts without reviewing access. The sampler does not collect command lines, environment variables or chat content. It sends no external reports and writes no telemetry files. There are no process or model controls.

## Development

`index.js` owns the host route and NVIDIA queries; `sample.py` collects Linux metrics. `client.js` is the browser entry. `locale/` holds plugin metadata, `tests/` the Node checks and `.github/workflows/` the Linux test job. Run `npm test` at the root. Tests include a local system sample; they do not establish GPU availability, browser rendering or compatibility with other DSH versions. For UI changes check the strip, sidebar, sorting, hidden-tab pause and both themes in DSH. Please use synthetic data in bug reports, not real process tables.

[MIT license](LICENSE). DSH, Python, psutil and NVIDIA utilities are external requirements, not redistributed here.
