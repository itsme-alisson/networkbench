# NetworkBench

**Compare a change, check a route or plan a subnet.** Use the portable toolkit at a customer site, run the same checks from a terminal, or open the full automation workbench for parsing and validation.

## Pick a way to work

| Environment | Start here | What you get |
| --- | --- | --- |
| Laptop, jump host or disconnected site | [Download the standalone HTML](docs/NetworkBench.html?raw=true) and open it in a modern browser | Nine tools in one file. No account, install or server. |
| Windows, macOS or Linux terminal | With Node.js 22+ run `node scripts/bench.cjs table --example` from the repository | The same nine checks with structured JSON output and no npm runtime dependencies. |
| Development workstation | Run `docker compose up --build -d` and open [NetworkBench](http://127.0.0.1:8000) | Eight automation editors with saved workspaces and a link to the nine quick tools. |

**Try it in a minute.** In [the portable file](docs/NetworkBench.html), choose **Table diff → Load example**. Both snapshots contain three BGP peers. Look for the peer that disappeared, its replacement and the session that dropped to Idle. Try switching the order of the rows and run the check again.

## Quick tools

| Task | Tool | Input |
| --- | --- | --- |
| Check boundaries and overlaps | `subnet` | IPv4 or IPv6 host/prefix, optionally a second list. IPv4 dotted masks and /31 links supported. |
| Look up a forwarding candidate | `route` | Destination IP and one CIDR per line with optional next-hop labels. Shows every longest match in a single table. |
| Consolidate address objects | `aggregate` | IPv4 and IPv6 hosts or prefixes. Exact coverage only. Review policy boundaries before combining. |
| Compare both sides of a trunk | `vlan` | Expected and observed VLAN IDs or ranges, 1–4094. |
| Normalise an address list | `mac` | One MAC-48 per line in dotted, compact, colon or hyphen notation. |
| Review terminal output | `diff` | Two text files or pasted blocks. Order and indentation matter. |
| Compare inventories and neighbour tables | `table` | CSV or tab-separated spreadsheets. Use a unique first column in the before snapshot. Headers must match. |
| Estimate the TCP bytes in flight | `capacity` | Nominal link rate in bits/s and round-trip times in ms. |
| Find matching events | `logs` | Text and a list of literal search terms. Prefix exclusions with `!`. |

Use **Open file** for UTF-8 input or paste text. Press **Ctrl+Enter** or **⌘+Enter** to run. **Copy report** copies all rows as readable text. **Save JSON** keeps the full structured report. Treat exported data as sensitive and review any untrusted text before pasting it into a spreadsheet. Quick tools do not send inputs to a server or write them to browser storage. Clear all tools before handing over a device. Your clipboard, downloads and browser session recovery are outside the tool's control.

### Terminal examples

Run from the checkout. The first two commands use built-in examples. The others read your files.

```sh
node scripts/bench.cjs --help
node scripts/bench.cjs route --example
node scripts/bench.cjs vlan --example
node scripts/bench.cjs diff before.txt after.txt
node scripts/bench.cjs table before.csv after.csv > report.json
node scripts/bench.cjs aggregate prefixes.txt
```

Use `-` for one input from stdin. For example, in PowerShell use `'192.0.2.1/31' | node scripts/bench.cjs subnet -`. In a POSIX shell use `echo '192.0.2.1/31' | node scripts/bench.cjs subnet -`. Exit 0 means the check ran, including when differences exist. Invalid input returns 2. Compare the rows in your pipeline to decide whether to proceed.

Each input accepts up to 100,000 characters. Text diff uses a bounded comparison matrix (six million cells). Table diff accepts up to 25,000 cells per side. The portable app needs a modern browser with JavaScript and BigInt. If your organisation disables local HTML scripts, use an approved installation of the CLI or Docker edition. The portable file has no external assets. Rebuild it with `node scripts/build-portable.cjs` after changing its source.

## Full automation workbench

The Docker edition saves edits on the host. Initial builds require internet access. Tools run locally after the first build. Keep the existing loopback binding on a trusted workstation. This is a single-user application without authentication.

| Tool | What it does |
| --- | --- |
| State Diff | Compare two JSON snapshots by peer, interface or another unique key. |
| Jinja | Render templates with JSON or YAML data, including network filters for IP addresses, subnets, and VLANs. |
| TextFSM | Turn device output into structured data. |
| TTP | Extract data from text using templates. |
| YANG + NETCONF | Validate a YANG module and check NETCONF XML against it offline. |
| XPath | Query XML using XPath expressions. |
| JSON | Validate and format JSON. |
| JSON ↔ YAML | Convert between the two formats. |

## Try State Diff

Three BGP peers before maintenance. Three afterwards. Did you lose a neighbour?

Open **State Diff → Examples → BGP · peer lost after maintenance**. The report shows a missing peer, a new one and a session that went from Established to Idle. Another VRF uses the same peer address and stays unchanged. A row count alone misses all three changes.

For a quick offline walkthrough, download [the standalone demo](docs/state-diff-demo.html) and open it in your browser. The demo contains three fixed examples. Run NetworkBench to compare your own data.

1. Paste a JSON array of objects into each pane. TextFSM results work directly.
2. Enter top-level fields under **Match by**, for example `vrf, peer` or `name`. Each combination must be unique in each snapshot. Use non-empty strings or numbers.
3. Put volatile fields such as `uptime, packets` under **Ignore**. Names are case-sensitive. Ignoring a field removes it from the report, **not from the locally saved inputs**.
4. Copy the JSON report into your change workflow. Review it for sensitive data before sharing.

Row order and object key order do not matter. Nested lists retain their order and numbers preserve their written form, so 1 and 1.0 differ. An empty array on one side means all records on the other side were added or removed. Check collection completeness before interpreting the result. A difference alone does not determine whether a change was safe.

For API users, POST to `/api/execute` with `tool` set to `state_diff`. Supply the before and after arrays as JSON strings in `input` and `template` respectively, plus the strings `match_fields` and optional `ignore_fields`. Parse the returned `result` string as JSON.

## Screenshots

**Render Jinja templates with network filters.**

![NetworkBench rendering VLAN ranges from a Jinja template](docs/screenshots/jinja-renderer.png)

**Parse device output into structured data.**

![NetworkBench parsing interface status with TextFSM](docs/screenshots/textfsm-parser.png)

**Convert JSON and YAML side by side.**

![NetworkBench converting a device configuration from JSON to YAML](docs/screenshots/json-yaml-converter.png)



## Get started

Install and start Docker Desktop, or Docker Engine with Compose. From the project folder, run:

```sh
docker compose up --build -d
```

Open **[NetworkBench](http://127.0.0.1:8000)** in your browser.

<details>
<summary>Running on Linux?</summary>

Prepare the local data folder before starting:

```sh
mkdir -p data
sudo chown 10001:10001 data
sudo chmod 700 data
```

</details>

## Using NetworkBench

- Choose a tool using the buttons at the top.
- Paste your data and template. Results update as you type.
- Pick an **Example** to try a tool. Examples are saved only after you edit them.
- Give your workspace a name to make it easier to find later.
- Use **Previous work** to search saved work for each tool, or **Open latest** to pick up where you left off.

Jinja includes network filters such as `ipaddr`, `ipsubnet`, and `vlan_parser`. The **i** icon beside its description shows the available filters and installed modules.

In **YANG + NETCONF**, paste one self-contained YANG module and optionally add XML. Try **Invalid MTU** and change `9999` to `1500` to see the result update. The tool checks standalone data, `config`, `edit-config`, data replies, and RPCs defined in your module. It treats configuration as a complete snapshot and never connects to a device.

## Your saved work

Edits save automatically to `data/workspaces/` in the project folder. Saved work stays there when you stop or rebuild the containers. There is no login; anyone using the app on your computer shares the same saved work.

**Delete saved** removes the selected workspace and its files. **Clean up all** permanently removes all saved workspaces and clears current drafts. Both ask for confirmation.

## Stop or restart

Stop the app:

```sh
docker compose down
```

Start it again without downloads:

```sh
docker compose up -d --no-build --pull never
```

## Development checks

Run the following from the repository root. Browser tests use Playwright as a development dependency only. The workflow in `.github/workflows/portable.yml` defines the OS and browser matrix. A configured job is not a verified result.

```sh
node scripts/build-portable.cjs
node --test tests/test_quick.cjs
node tests/test_editors.cjs
node tests/test_workspaces.cjs
docker build --target test -t networkbench-test .
docker run --rm --network none networkbench-test
```
