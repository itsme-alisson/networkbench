# NetworkBench

A local toolkit for network automation engineers. Render templates, parse device output, compare network snapshots, validate data, and convert between JSON and YAML—all from your browser.

Your data stays on your computer. No account required, no analytics, and no cloud services. The first build needs internet access; after that, the tools work offline.

## Tools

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
