# Project 03 — Linux Server Monitoring Lab

[![Grafana](https://img.shields.io/badge/visualization-Grafana-orange)](https://grafana.com/oss/grafana/) [![Prometheus](https://img.shields.io/badge/metrics-Prometheus-orange)](https://prometheus.io/) [![Loki](https://img.shields.io/badge/logs-Loki-blue)](https://grafana.com/oss/loki/) [![Alloy](https://img.shields.io/badge/agent-Grafana%20Alloy-orange)](https://grafana.com/oss/alloy/)

Build a small monitoring system for six Linux VMs. Run Grafana, Prometheus, and Loki in Docker on a Linux Mint machine. Install Node Exporter on each VM to send system metrics to Prometheus. Install Grafana Alloy on each VM to send system journal logs to Loki. Use Grafana to explore metrics and logs.

**Who this guide is for:** beginners who want to learn server monitoring in a VMware lab. Each section explains what to do, where to run the commands, and how to confirm the result.

**Learning outcomes**

- Explain how metrics and logs travel from a Linux VM to Grafana.
- Run Grafana, Prometheus, and Loki with Docker Compose.
- Install Node Exporter and Grafana Alloy as system services.
- Configure Prometheus scrape targets and Grafana data sources.
- Search logs with LogQL and query metrics with PromQL.
- Troubleshoot common connection, service, and file-permission problems.

**Lab status:** The Mint monitoring host is `192.168.100.1` on VMware `vmnet8`. Prometheus showed all six VM targets UP, and the Loki view showed logs for all six hosts. The Node Exporter metrics dashboard import is covered in Step 5.

## Architecture at a glance

```mermaid
flowchart LR
  subgraph HOST["Linux Mint monitoring host · 192.168.100.1"]
    G["Grafana · :3000"]
    P["Prometheus · :9090"]
    L["Loki · :3100"]
    G --> P
    G --> L
  end
  subgraph VMS["Six Linux VMs · VMware 192.168.100.0/24"]
    N1["Node Exporter · :9100"]
    A1["Grafana Alloy"]
    N2["Node Exporter · :9100"]
    A2["Grafana Alloy"]
    NN["... four more VMs"]
  end
  N1 -->|"host metrics"| P
  N2 -->|"host metrics"| P
  A1 -->|"system journal logs"| L
  A2 -->|"system journal logs"| L
  NN --> P
  NN --> L
```

Prometheus polls Node Exporter every 15 seconds. Alloy reads each VM's system journal and pushes log entries to Loki. Grafana reads both data sources. Grafana, Prometheus, and Loki run as Docker containers on Mint; the agents run as Linux services on the VMs.

## What each tool does

Think of monitoring as answering three questions: **Is the machine healthy? What changed? Where can I see the evidence?** This stack uses numeric measurements for health and text logs for events.

| Tool | Plain-language job | Example |
|---|---|---|
| **Node Exporter** | Reads operating-system measurements on one Linux VM and exposes them at `/metrics`. | CPU time, available memory, filesystem space, network bytes. |
| **Prometheus** | Visits each Node Exporter endpoint every 15 seconds and stores the returned numeric measurements as time series. | “How much free disk space did `jenkins` have over the last hour?” |
| **Grafana Alloy** | Runs on each VM, reads its systemd journal, and sends log entries to Loki. | Service starts, SSH events, system errors, package updates. |
| **Loki** | Stores logs from the VMs and lets you search them with labels and LogQL. | “Show journal lines from Jenkins containing `error`.” |
| **Grafana** | The web interface for exploring and visualizing data from Prometheus and Loki. | Compare host metrics, search logs, view dashboards, and create alerts. |
| **Docker Compose** | Starts and manages Grafana, Prometheus, and Loki together on Mint. | Start the stack with `docker compose up -d`. |

Prometheus and Loki store different kinds of information. A **metric** is a number with a name, labels, and timestamps, such as free bytes on a filesystem. A **log** is a timestamped text event, such as “Jenkins service started.” Metrics are useful for seeing trends and measuring thresholds. Logs help explain events around a change or problem. Grafana can show both so an operator can compare them.

Node Exporter reports the Linux host's health. It does not automatically report whether Jenkins builds are succeeding or whether SonarQube scans are healthy. Application-level monitoring needs the application's metrics endpoint, a plugin, or another exporter.

## Why monitor servers?

Monitoring helps a lab operator:

- Notice a server or exporter has stopped responding.
- Find growing CPU, memory, or disk use before it causes an outage.
- Compare machines and learn which resources a service uses.
- Investigate an incident by checking metrics and logs for the same host and time range.
- Check whether a service restarted or reported errors after a deployment or configuration change.
- Build a record of normal behavior, which makes unusual behavior easier to spot.

Monitoring does not automatically fix a failure. It gives you evidence sooner, helps narrow the cause, and can notify you when a rule is crossed.

## Practical monitoring scenarios

### Scenario 1: Find a VM that stopped responding

In Prometheus, run:

```promql
up{job="nodes"}
```

Each VM should return `1`. A value of `0` means Prometheus could not scrape that target on its latest attempt. Check the VM's Node Exporter service, the IP in `prometheus.yml`, and whether the VM firewall allows Mint (`192.168.100.1`) to reach port `9100`.

### Scenario 2: Check whether CPU use is high

This query estimates non-idle CPU percentage over the last five minutes, grouped by host:

```promql
100 * (1 - avg by (host) (
  rate(node_cpu_seconds_total{job="nodes",mode="idle"}[5m])
))
```

If a host stays high, compare its trend with other hosts. Then check that host's journal for service starts or errors during the same time window. A high reading is a clue to investigate; it is not automatically a problem if the workload is expected.

### Scenario 3: Check memory pressure

This query shows the percentage of memory in use, based on memory not available to Linux:

```promql
100 * (
  1 - node_memory_MemAvailable_bytes{job="nodes"}
      / node_memory_MemTotal_bytes{job="nodes"}
)
```

Use it to compare hosts or see whether memory use keeps rising. Linux uses spare memory for cache, so look at `MemAvailable` and the trend instead of treating cached memory alone as a failure.

### Scenario 4: Catch a filling root filesystem

This query reports root filesystem usage as a percentage:

```promql
100 * (1 -
  node_filesystem_avail_bytes{job="nodes",mountpoint="/",fstype!~"tmpfs|overlay"}
  /
  node_filesystem_size_bytes{job="nodes",mountpoint="/",fstype!~"tmpfs|overlay"}
)
```

Use the graph to see whether space is steadily shrinking. If it is, use the host label in Loki to look for package installs, application errors, or other events around the same time. The actual cleanup should happen on the VM after you identify what is using space.

### Scenario 5: Investigate an application or system error

Select **Loki** in Grafana Explore and search Jenkins journal entries containing `error`:

```logql
{host="jenkins",job="journal"} |= "error"
```

To search Nexus logs instead, change the host label:

```logql
{host="nexus",job="journal"} |= "error"
```

If an application writes logs only to a file and does not send them to the system journal, Alloy needs an additional file source before those lines will appear in Loki.

### Scenario 6: Look for unusual network activity

This query shows receive traffic by network interface, in bytes per second over five minutes:

```promql
rate(node_network_receive_bytes_total{job="nodes",device!="lo"}[5m])
```

Use it to compare interfaces or spot a sudden change. It is host network traffic, not a breakdown by application or remote user.

### A simple incident investigation flow

1. Check the host's `up` value to confirm Prometheus is receiving metrics.
2. Look at CPU, memory, disk, or network graphs around the time the issue began.
3. In Grafana Explore, select Loki and filter by the same `host` label and time range.
4. Read nearby log entries for service restarts, errors, or configuration changes.
5. Fix the cause on the VM, then return to the dashboard and confirm the metric or log behavior changed as expected.

## Lab machines

| Machine | Host label | IP address | OS noted during setup |
|---|---|---:|---|
| CentOS 1 | `centos-1` | `192.168.100.11` | CentOS Stream |
| CentOS 2 | `centos-2` | `192.168.100.12` | CentOS Stream |
| Sonar | `sonar` | `192.168.100.21` | Ubuntu 26.04 |
| Jenkins | `jenkins` | `192.168.100.22` | Ubuntu |
| Nexus | `nexus` | `192.168.100.23` | Linux VM |
| Ubuntu-Node-3 | `node-1` | `192.168.100.24` | Ubuntu |
| Monitoring host | `mint-monitor` | `192.168.100.1` | Linux Mint, VMware `vmnet8` |

Use each VM's **host label** exactly as shown in the Prometheus and Loki examples. The monitoring host address for this lab is `192.168.100.1`, not the Mint Wi-Fi address.

## Requirements

- A Linux Mint monitoring host with Docker Engine and the Docker Compose plugin installed.
- Six Linux VMs connected to the same VMware `192.168.100.0/24` network.
- `curl` and `tar` on the VMs for the Node Exporter install.
- Internet access from the Linux VMs to install Node Exporter and Alloy.
- `sudo` access on each VM.

## 1. Create the monitoring stack on Mint

Open a terminal on Mint and create the project folder:

```bash
mkdir -p ~/monitoring/provisioning/datasources
cd ~/monitoring
```

Create a private local file for the Grafana admin password. Do not add `.env` to GitHub.

```bash
umask 077
printf 'GF_SECURITY_ADMIN_PASSWORD=%s\n' "$(openssl rand -hex 24)" > .env
```

To see the generated password when you need to sign in:

```bash
cat ~/monitoring/.env
```

### Docker Compose file

Create `~/monitoring/docker-compose.yml`:

```yaml
services:
  prometheus:
    image: prom/prometheus:latest
    container_name: prometheus
    restart: unless-stopped
    command:
      - --config.file=/etc/prometheus/prometheus.yml
      - --storage.tsdb.retention.time=15d
    volumes:
      - ./prometheus.yml:/etc/prometheus/prometheus.yml:ro
      - prom-data:/prometheus
    ports:
      - "192.168.100.1:9090:9090"

  loki:
    image: grafana/loki:latest
    container_name: loki
    restart: unless-stopped
    command: -config.file=/etc/loki/loki-config.yaml
    volumes:
      - ./loki-config.yaml:/etc/loki/loki-config.yaml:ro
      - loki-data:/loki
    ports:
      - "192.168.100.1:3100:3100"

  grafana:
    image: grafana/grafana:latest
    container_name: grafana
    restart: unless-stopped
    env_file:
      - .env
    volumes:
      - grafana-data:/var/lib/grafana
      - ./provisioning:/etc/grafana/provisioning:ro
    ports:
      - "192.168.100.1:3000:3000"
    depends_on:
      - prometheus
      - loki

volumes:
  prom-data:
  loki-data:
  grafana-data:
```

The ports bind to Mint's VMware `vmnet8` address. This lets the lab VMs reach the services through that interface. Prometheus and Loki do not have built-in login in this example, so keep these ports on the lab network.

### Prometheus configuration

Create `~/monitoring/prometheus.yml`:

```yaml
global:
  scrape_interval: 15s

scrape_configs:
  - job_name: prometheus
    static_configs:
      - targets:
          - localhost:9090

  - job_name: nodes
    static_configs:
      - targets:
          - 192.168.100.11:9100
        labels:
          host: centos-1

      - targets:
          - 192.168.100.12:9100
        labels:
          host: centos-2

      - targets:
          - 192.168.100.21:9100
        labels:
          host: sonar

      - targets:
          - 192.168.100.22:9100
        labels:
          host: jenkins

      - targets:
          - 192.168.100.23:9100
        labels:
          host: nexus

      - targets:
          - 192.168.100.24:9100
        labels:
          host: node-1
```

Prometheus runs inside a container. Its `localhost:9090` target points to the Prometheus container itself. The six other targets point to Node Exporter on the VMs.

### Loki configuration

Create `~/monitoring/loki-config.yaml`:

```yaml
auth_enabled: false

server:
  http_listen_port: 3100

common:
  instance_addr: 127.0.0.1
  path_prefix: /loki
  storage:
    filesystem:
      chunks_directory: /loki/chunks
      rules_directory: /loki/rules
  replication_factor: 1
  ring:
    kvstore:
      store: inmemory

schema_config:
  configs:
    - from: 2024-01-01
      store: tsdb
      object_store: filesystem
      schema: v13
      index:
        prefix: index_
        period: 24h

limits_config:
  retention_period: 168h

compactor:
  working_directory: /loki/compactor
  retention_enabled: true
  delete_request_store: filesystem
```

This lab config keeps logs for seven days (`168h`) in a single-node filesystem store. Increase the retention only after checking the VM has enough disk space.

### Grafana data sources

Create `~/monitoring/provisioning/datasources/ds.yaml`:

```yaml
apiVersion: 1
datasources:
  - name: Prometheus
    type: prometheus
    access: proxy
    url: http://prometheus:9090
    isDefault: true
  - name: Loki
    type: loki
    access: proxy
    url: http://loki:3100
```

Make the config files readable by the containers, then start the stack:

```bash
cd ~/monitoring
chmod 755 provisioning provisioning/datasources
chmod 644 prometheus.yml loki-config.yaml provisioning/datasources/ds.yaml
docker compose config
docker compose up -d
docker compose ps
```

Expected containers: `grafana`, `prometheus`, and `loki`, all with status `Up`.

Check Loki from Mint:

```bash
curl http://192.168.100.1:3100/ready
```

Open Grafana at [http://192.168.100.1:3000](http://192.168.100.1:3000) and sign in with username `admin` and the password in `~/monitoring/.env`.

## 2. Install Node Exporter on every VM

Run the following block on **each of the six VMs**. It works on Ubuntu and CentOS Stream on `x86_64` Linux. Node Exporter exposes host metrics on port `9100`.

```bash
VERSION=$(curl -fsSL https://api.github.com/repos/prometheus/node_exporter/releases/latest \
  | sed -n 's/.*"tag_name": "v\([^"]*\)".*/\1/p')
test -n "$VERSION" || { echo "Could not read the Node Exporter version"; exit 1; }

WORKDIR=$(mktemp -d)
cd "$WORKDIR"
curl -fL -o node_exporter.tar.gz \
  "https://github.com/prometheus/node_exporter/releases/download/v${VERSION}/node_exporter-${VERSION}.linux-amd64.tar.gz"
tar -xzf node_exporter.tar.gz

sudo install -m 0755 \
  "node_exporter-${VERSION}.linux-amd64/node_exporter" \
  /usr/local/bin/node_exporter

if ! id node_exporter >/dev/null 2>&1; then
  sudo useradd --no-create-home --shell /sbin/nologin node_exporter
fi

sudo tee /etc/systemd/system/node_exporter.service >/dev/null <<'EOF'
[Unit]
Description=Prometheus Node Exporter
After=network-online.target

[Service]
User=node_exporter
ExecStart=/usr/local/bin/node_exporter
Restart=always

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl daemon-reload
sudo systemctl enable --now node_exporter
curl -fsS http://127.0.0.1:9100/metrics | head -n 3
```

The final command should print Prometheus metric lines. If you see a `curl: (23)` after three lines, that can be from `head` closing the output pipe; the service can still be running. Check it with:

```bash
sudo systemctl status node_exporter --no-pager
```

### Allow Prometheus to scrape each VM

On an Ubuntu VM using UFW:

```bash
sudo ufw allow from 192.168.100.1 to any port 9100 proto tcp
```

On a CentOS VM using firewalld:

```bash
sudo firewall-cmd --permanent --add-rich-rule='rule family="ipv4" source address="192.168.100.1/32" port port="9100" protocol="tcp" accept'
sudo firewall-cmd --reload
```

These rules allow the Mint monitoring host to connect to Node Exporter. Apply only the firewall command used by that VM.

## 3. Install Grafana Alloy on every VM

Alloy reads each VM's systemd journal and sends those log entries to Loki at `192.168.100.1:3100`. Install Alloy on every VM, then use that VM's hostname in its config.

### Ubuntu install

Run on Ubuntu VMs:

```bash
sudo mkdir -p /etc/apt/keyrings
sudo wget -O /etc/apt/keyrings/grafana.asc https://apt.grafana.com/gpg-full.key
sudo chmod 644 /etc/apt/keyrings/grafana.asc
echo "deb [signed-by=/etc/apt/keyrings/grafana.asc] https://apt.grafana.com stable main" \
  | sudo tee /etc/apt/sources.list.d/grafana.list
sudo apt-get update
sudo apt-get install -y alloy
```

### CentOS Stream install

Run on CentOS Stream VMs:

```bash
wget -q -O /tmp/grafana.gpg https://rpm.grafana.com/gpg.key
sudo rpm --import /tmp/grafana.gpg

sudo tee /etc/yum.repos.d/grafana.repo >/dev/null <<'EOF'
[grafana]
name=grafana
baseurl=https://rpm.grafana.com
repo_gpgcheck=1
enabled=1
gpgcheck=1
gpgkey=https://rpm.grafana.com/gpg.key
sslverify=1
EOF

sudo dnf install -y alloy
```

### Configure Alloy on each VM

The table's hostname labels are `centos-1`, `centos-2`, `sonar`, `jenkins`, `nexus`, and `node-1`. Check `hostname -s` first. If it matches the table, the following command uses it automatically:

```bash
HOST_LABEL=$(hostname -s)
echo "Alloy host label: $HOST_LABEL"

sudo tee /etc/alloy/config.alloy >/dev/null <<EOF
loki.source.journal "journal" {
  forward_to = [loki.write.default.receiver]
  labels = {
    job = "journal",
    host = "${HOST_LABEL}",
  }
}

loki.write "default" {
  endpoint {
    url = "http://192.168.100.1:3100/loki/api/v1/push"
  }
}
EOF

sudo usermod -aG adm,systemd-journal alloy
sudo systemctl enable --now alloy
sudo systemctl restart alloy
sudo systemctl status alloy --no-pager
```

If the hostname printed by `hostname -s` differs from the table, edit the `host =` value in `/etc/alloy/config.alloy` to the table's host label. Alloy needs journal-reading group access. The config above ships the system journal; application logs stored only in separate files need an additional Alloy file source.

## 4. Verify metrics and logs

### Check all Prometheus targets

Open [Prometheus Targets](http://192.168.100.1:9090/targets). You should see the Prometheus target and six entries under `nodes` as `UP`.

You can also run this query in Prometheus:

```promql
up
```

Expected: one Prometheus series with value `1` and six `nodes` series with value `1`.

### Check logs in Grafana

1. Open Grafana and choose **Explore**.
2. Select the **Loki** data source.
3. Enter this LogQL query:

   ```logql
   {job="journal"}
   ```

4. Filter one VM by its host label, for example:

   ```logql
   {host="jenkins"}
   ```

Replace `jenkins` with `centos-1`, `centos-2`, `sonar`, `nexus`, or `node-1` to view another VM. Confirm each of the six labels appears in Loki's label browser.

## 5. Import a Node Exporter metrics dashboard

The log drilldown view shows logs. Import a metrics dashboard to see CPU, memory, filesystem, network, and system graphs.

1. In Grafana, open **Dashboards**.
2. Choose **New → Import**.
3. Enter dashboard ID **12515** for **Node Exporter Full**.
4. Select the **Prometheus** data source.
5. Click **Import**.
6. Select the `nodes` job in the dashboard's job selector. Use its instance or host selector to choose one VM or all VMs.

The current [Node Exporter Full dashboard](https://grafana.com/grafana/dashboards/12515-node-exporter-full/) includes updates over the older dashboard ID 1860. After import, check that the panels show metric data for the six VM targets.

## Dashboard design examples for Cloud and DevOps work

A dashboard is most useful when it answers one operator question quickly. Start with an overview, then create a focused dashboard for a cluster, database, or delivery pipeline. Use variables such as `host`, `cluster`, `namespace`, and `environment` so one dashboard can filter a larger system.

### Example visual layout

The image below is a **design mockup with made-up sample values**, not a screenshot of the lab's live data. It shows a useful arrangement: health cards at the top, host trends and status in the middle, then Kubernetes and database panels below.

![Illustrative Cloud and DevOps monitoring dashboard mockup](docs/monitoring-dashboard-design-example.jpg)

### Dashboard templates to build

| Dashboard | Top row | Main panels | Useful filters | Data needed |
|---|---|---|---|---|
| **Linux fleet overview** | Hosts up, CPU, memory, root disk, active alerts | CPU and memory by host, host availability, disk use, network traffic, recent error logs | `host`, time range | Node Exporter, Prometheus, Alloy, Loki. This matches the current six-VM lab. |
| **Kubernetes cluster health** | Nodes ready, pods running/pending/failed, unavailable replicas, active alerts | Pod restarts, CPU and memory against requests/limits, deployment desired vs available replicas, API server errors and latency, persistent volume use | `cluster`, `namespace`, `node`, workload | Kubernetes metrics from kubelet/cAdvisor and kube-state-metrics, collected by a Prometheus Kubernetes monitoring stack. |
| **Database health** | Instance status, connections used, query latency, storage remaining | Query/transaction rate, p95 latency, connection pool, cache hit ratio, disk/IOPS, replication lag, lock waits, database error logs | `environment`, database, instance | A database exporter such as PostgreSQL or MySQL exporter, or cloud-provider metrics for a managed database. Available metrics depend on the database engine and configuration. |
| **CI/CD delivery** | Builds running, queue length, success rate, deployments today | Build duration, failure trend, queue age, agent availability, deployment and rollback events, Jenkins errors | `job`, branch, environment | Jenkins Prometheus metrics plugin or an exporter, plus Jenkins/system logs in Loki. |
| **AWS service overview** | EC2 status, load balancer target health, RDS status, EKS cluster health, active alarms | EC2 CPU/network, ALB requests and 5xx errors, RDS connections and free storage, EKS node/pod health, CloudWatch log errors | `account`, `region`, service, cluster | CloudWatch metrics and logs; Prometheus and exporters for workloads that expose Prometheus metrics. |

### A practical layout for each dashboard

1. **Top row — current health:** use a few large stat panels for availability, error rate, latency, or resource use. Give each panel a clear unit and threshold.
2. **Second row — trends:** use time-series charts to show how the important values changed over the selected time range.
3. **Third row — breakdown:** show which host, namespace, database, service, or pipeline is causing the largest change.
4. **Bottom row — investigation:** show recent errors or events from Loki, filtered to the same service or host.
5. **Add filters:** let the viewer choose a host, cluster, namespace, database, environment, or time range. Keep the filter names consistent across dashboards.

Use consistent colors: green for healthy, amber for a threshold that needs attention, and red for a failure. Use one panel for one question. Put units in the panel configuration (`percent`, `bytes`, `requests/sec`, `milliseconds`) so a viewer does not have to guess what a number means.

### Example metrics for future dashboards

These are panel ideas. They require the relevant exporter or cloud integration to be installed; they do not all exist in the current six-VM lab.

| Area | Example measurements |
|---|---|
| Linux host | `up`, CPU busy percent, memory available, filesystem free percent, network receive/transmit bytes per second, system load |
| Kubernetes | Node Ready, pod phase counts, container restarts, deployment replica availability, CPU/memory usage and requests, API server request rate and errors |
| Database | Active/max connections, query rate, p95 query latency, replication delay, free storage, cache hit ratio, deadlocks or lock waits |
| CI/CD | Build success/failure counts, build duration, queue depth, deployment frequency, rollback count, agent availability |
| AWS | EC2 status checks and CPU, ALB request count and target 5xx, RDS connections/free storage, EKS node and pod health, CloudWatch alarm state |

### Ready-to-use PromQL panel examples for this lab

Create a panel in Grafana, select **Prometheus**, and paste one query below. Set the panel visualization and unit as shown. These queries use the `nodes` job and labels from this guide.

| Panel | PromQL | Visualization / unit |
|---|---|---|
| Nodes currently reachable | `sum(up{job="nodes"})` | Stat / count; expected `6` |
| Fleet availability | `100 * avg(up{job="nodes"})` | Stat / percent |
| CPU busy by host | `100 * (1 - avg by (host) (rate(node_cpu_seconds_total{job="nodes",mode="idle"}[5m])))` | Time series / percent |
| Available memory by host | `node_memory_MemAvailable_bytes{job="nodes"} / 1024^3` | Time series / gibibytes |
| Root filesystem used by host | `100 * (1 - node_filesystem_avail_bytes{job="nodes",mountpoint="/",fstype!~"tmpfs|overlay"} / node_filesystem_size_bytes{job="nodes",mountpoint="/",fstype!~"tmpfs|overlay"})` | Gauge or time series / percent |
| Network receive by host | `sum by (host) (rate(node_network_receive_bytes_total{job="nodes",device!="lo"}[5m]))` | Time series / bytes per second |

For the fleet overview, place the two Stat panels first, then CPU and memory trends, then filesystem and network charts. Add a dashboard variable for `host` so the viewer can choose one VM or all six. If a panel is empty, first confirm its metric exists in Prometheus by searching for the metric name in Grafana Explore.

### Example queries for future platforms

These metric names need the listed integration and are **not** supplied by Node Exporter alone. They are examples to adapt after the platform metrics are installed.

| Platform | Example query | Source |
|---|---|---|
| Kubernetes pod restarts in 15 minutes | `sum by (namespace, pod) (increase(kube_pod_container_status_restarts_total[15m]))` | kube-state-metrics |
| Kubernetes unavailable deployment replicas | `sum by (namespace, deployment) (kube_deployment_status_replicas_unavailable)` | kube-state-metrics |
| Kubernetes node Ready state | `kube_node_status_condition{condition="Ready",status="true"}` | kube-state-metrics |
| PostgreSQL active connections (exporter-specific) | `sum(pg_stat_activity_count)` | PostgreSQL Prometheus exporter |

The Kubernetes and database exporter metric names can vary with exporter version and configuration. Check the target's `/metrics` page and use the metric names that it actually exposes. For a database dashboard, pair resource metrics with application request latency and database logs; a database's CPU graph by itself does not explain slow queries.

For an incident, put the metric and logs on the same host or service filter and time range. A CPU rise can show **when** a problem began; a nearby log entry may explain **what** happened. This combination helps the operator form a cause to investigate, but the dashboard alone does not prove the cause.

## 6. Optional: add alerts

Alerts are not required for metrics and logs collection. Once the dashboard works, create a Grafana alert for a VM that goes down using this Prometheus expression:

```promql
up{job="nodes"} == 0
```

For a root filesystem usage alert above 85%, this PromQL expression returns matching nodes:

```promql
(1 - node_filesystem_avail_bytes{job="nodes",mountpoint="/",fstype!~"tmpfs|overlay"}
  / node_filesystem_size_bytes{job="nodes",mountpoint="/",fstype!~"tmpfs|overlay"}) * 100 > 85
```

In Grafana, open **Alerting → Alert rules → New alert rule**, select Prometheus, enter the expression, and choose an evaluation interval and notification contact point. A contact point is required to deliver notifications.

## 7. Start and stop the stack

On Mint, from `~/monitoring`:

```bash
docker compose ps
docker compose up -d
docker compose stop
docker compose start
```

Docker is enabled to start at boot. If Docker is inactive after a reboot:

```bash
sudo systemctl start docker
cd ~/monitoring
docker compose up -d
docker compose ps
```

Prometheus, Loki, and Grafana data are stored in Docker named volumes. Back up the monitoring VM or the named volumes before removing the stack. Do not run `docker compose down -v` unless you intend to delete the stored monitoring data.

## Troubleshooting

### A container is stopped or restarting

On Mint:

```bash
cd ~/monitoring
docker compose ps -a
docker compose logs --tail=50 prometheus loki grafana
```

If Docker is inactive, start it and then run `docker compose up -d` as shown above.

### Grafana does not open

Check the container and use the VMnet8 address:

```bash
cd ~/monitoring
docker compose ps
curl -I http://192.168.100.1:3000
```

A `302` response with `Location: /login` means Grafana is responding. The `127.0.0.1` URL may fail because the Compose file binds Grafana to `192.168.100.1`.

### A Prometheus target is DOWN

On the VM, check Node Exporter:

```bash
sudo systemctl status node_exporter --no-pager
curl -fsS http://127.0.0.1:9100/metrics | head -n 3
```

From Mint, test the VM's target address, for example:

```bash
curl -fsS http://192.168.100.22:9100/metrics | head -n 3
```

Check the VM's firewall rule and confirm the target IP in `~/monitoring/prometheus.yml`.

### Loki returns no logs for a host

First select **Loki** as the Grafana data source. On the VM, check Alloy and its journal access:

```bash
sudo systemctl status alloy --no-pager -l
sudo journalctl -u alloy -n 40 --no-pager
id alloy
curl -sS http://192.168.100.1:3100/ready
```

Confirm the `host` label in `/etc/alloy/config.alloy` matches the label used by the LogQL query. For example, `host = "nexus"` must be queried with `{host="nexus"}`.

### Prometheus or Loki cannot read its config

On Mint:

```bash
cd ~/monitoring
chmod 644 prometheus.yml loki-config.yaml provisioning/datasources/ds.yaml
chmod 755 provisioning provisioning/datasources
docker compose up -d
```

## Files to commit to GitHub

Commit the documentation and non-secret service configuration. Keep `.env` out of GitHub.

```text
README.md
docker-compose.yml
prometheus.yml
loki-config.yaml
provisioning/datasources/ds.yaml
.gitignore
```

Suggested `.gitignore`:

```gitignore
.env
```

Before pushing, check that `.env` is not staged:

```bash
git status --short
```

## References

- [Grafana Alloy installation for Linux](https://grafana.com/docs/alloy/latest/set-up/install/linux/)
- [Grafana Alloy systemd journal source](https://grafana.com/docs/alloy/latest/reference/components/loki/loki.source.journal/)
- [Node Exporter Full dashboard](https://grafana.com/grafana/dashboards/12515-node-exporter-full/)
