# Project 04 — AWS Managed Monitoring with Grafana, Prometheus, and CloudWatch

[![Amazon Managed Grafana](https://img.shields.io/badge/dashboards-Amazon%20Managed%20Grafana-orange)](https://aws.amazon.com/grafana/)
[![Amazon Managed Prometheus](https://img.shields.io/badge/metrics-Amazon%20Managed%20Prometheus-orange)](https://aws.amazon.com/prometheus/)
[![Amazon CloudWatch](https://img.shields.io/badge/AWS%20metrics%20and%20logs-CloudWatch-blue)](https://aws.amazon.com/cloudwatch/)

This beginner project designs a managed monitoring platform for AWS workloads. Amazon Managed Grafana provides dashboards, Amazon Managed Service for Prometheus stores Prometheus metrics, and Amazon CloudWatch supplies AWS service metrics and logs. A small EC2 example shows how to forward Node Exporter metrics to Prometheus. EKS and RDS are covered as next steps.

> **This is a setup guide, not a deployment.** No AWS resources were created by writing this repository. AWS services and compute resources can incur charges. Check pricing and create a budget alert before you follow the lab.

## What you will learn

- How AWS-managed Grafana, Prometheus, and CloudWatch fit together.
- How to separate infrastructure metrics, application metrics, and logs.
- How to design dashboards for EC2, EKS/Kubernetes, RDS databases, load balancers, and CI/CD.
- How to use IAM roles and private networking instead of putting AWS keys in config files.
- How to check that metrics arrive and remove lab resources when finished.

## Architecture

```mermaid
flowchart LR
  AMG["Amazon Managed Grafana"]
  AMP["Amazon Managed Prometheus"]
  CW["Amazon CloudWatch metrics and logs"]

  EC2["EC2 Linux hosts"] -->|"Node Exporter :9100"| ADOT["ADOT Collector with SigV4"]
  ADOT -->|"Prometheus remote_write"| AMP
  EKS["Amazon EKS"] -->|"managed Prometheus scraper"| AMP
  EKS -->|"CloudWatch Observability add-on"| CW
  EC2 -->|"CloudWatch Agent: memory, disk, logs"| CW
  RDS["Amazon RDS"] -->|"service metrics and optional logs"| CW
  ALB["Application Load Balancer"] -->|"service metrics"| CW
  AMG -->|"queries"| AMP
  AMG -->|"queries"| CW
```

**Data path in plain language:** agents or AWS services collect measurements; Prometheus-compatible measurements go to AMP; AWS service metrics and selected logs go to CloudWatch; Grafana reads both and displays them together. The data source still owns the data: dashboards do not move metrics from CloudWatch into AMP or logs from CloudWatch into Loki.

## Which tool does what?

| Service | Use in this project | Example |
|---|---|---|
| **Amazon Managed Grafana (AMG)** | Managed Grafana dashboards, exploration, and alert rules. AWS operates the Grafana workspace. | One dashboard shows EC2, EKS, RDS, and ALB health. |
| **Amazon Managed Service for Prometheus (AMP)** | Managed, Prometheus-compatible metrics storage and query service. | Store Node Exporter, Kubernetes, and application metrics. |
| **Amazon CloudWatch** | AWS service metrics, alarms, log groups, and optional host/container telemetry. | RDS connections, ALB 5xx errors, EC2 status checks, and application logs. |
| **Node Exporter** | Exposes Linux host metrics in Prometheus format. | CPU, memory, disk, and network measurements from EC2. |
| **AWS Distro for OpenTelemetry (ADOT)** | Scrapes Prometheus endpoints and sends samples to AMP using AWS SigV4 authentication. | Collect Node Exporter metrics and remote-write them to an AMP workspace. |
| **CloudWatch Agent** | Adds guest OS metrics such as memory and disk usage and sends configured host logs to CloudWatch. | Memory percentage and `/var/log/syslog`. |

EC2's standard CloudWatch metrics do not include every guest operating-system measurement. Use CloudWatch Agent for guest memory/disk details or Node Exporter plus ADOT for Prometheus metrics. RDS publishes service metrics to CloudWatch without installing an agent on the database.

## Before you start: keep the lab small and watch cost

1. Pick one AWS Region and create the AMP workspace, Grafana workspace, and test workload in that Region where the services are supported.
2. Use an existing AWS account and a lab-only naming prefix such as `devops-monitoring-lab`.
3. Check current prices for [Amazon Managed Grafana](https://aws.amazon.com/grafana/pricing/), [Amazon Managed Prometheus](https://aws.amazon.com/prometheus/pricing/), and [CloudWatch](https://aws.amazon.com/cloudwatch/pricing/). Costs can depend on active Grafana users, ingested metric samples, CloudWatch metrics, log ingestion, and log retention.
4. Set an AWS Budget alert. It warns you about spend; it does not automatically stop resources.
5. Start with one EC2 host. Add EKS and RDS only when you are ready for those resources and their charges.

## Part 1 — Create an AMP workspace

1. Sign in to the AWS Console and select your chosen Region.
2. Search for **Amazon Managed Service for Prometheus**.
3. Choose **Create workspace**. Name it `devops-monitoring-lab` and add a tag such as `Project=devops-monitoring-lab`.
4. Create the workspace and wait until its status is **Active**.
5. Open the workspace details and record the workspace ID and remote-write endpoint in a private note. Do not put credentials or account secrets in this repository.

The new workspace is empty until a scraper or collector sends it metrics.

## Part 2 — Create an Amazon Managed Grafana workspace

1. Search for **Amazon Managed Grafana** and choose **Create workspace**.
2. Give it a name such as `devops-monitoring-lab` and select the same Region.
3. Choose **Service managed** permissions for the lab so the workspace can use AWS data-source permissions that you enable. Follow your account's IAM Identity Center setup to grant your own user access to the workspace.
4. Create the workspace and open its Grafana URL after it becomes ready.
5. In the AWS data source configuration for the workspace, enable **Amazon Managed Service for Prometheus** and **CloudWatch**. Select the correct Region and AMP workspace.
6. In Grafana, open **Connections → Data sources**. Confirm that both data sources appear and use **Save & test** where available.

If your account does not have IAM Identity Center configured, use the AWS console's current AMG workspace onboarding instructions. Do not share the Grafana workspace URL as a substitute for granting access.

## Part 3 — Send EC2 Linux metrics to AMP

This is the first workload path. It uses Node Exporter on one EC2 instance and an ADOT Collector with an EC2 instance profile. The collector needs permission to write to the intended AMP workspace. **Do not paste long-lived AWS access keys into the collector config.**

### 3.1 Prepare the EC2 host and security group

1. Use a small Linux EC2 instance in a VPC that can reach AMP's regional endpoint over HTTPS.
2. Install and enable Node Exporter on the host. Use the Ubuntu/CentOS install steps in [Project 03 — Linux Server Monitoring Lab](../server-monitoring-lab/README.md#2-install-node-exporter-on-every-vm).
3. Keep port `9100` private. If a separate collector host scrapes Node Exporter, allow inbound TCP `9100` only from that collector's security group. Do not open it to `0.0.0.0/0`.
4. Attach an IAM instance profile to the collector with the required AMP remote-write permission scoped to the lab workspace where supported. Use Systems Manager Session Manager for administration rather than opening SSH to the internet.

### 3.2 Configure ADOT remote write

Copy [`config/adot-ec2-collector.yaml`](config/adot-ec2-collector.yaml) and replace the Region, workspace ID, private IP, and host label. Install/run the ADOT Collector on the same host or a separate collector host using the current AWS ADOT instructions. The collector uses the EC2 instance role credential chain and signs requests with SigV4.

The core parts of the configuration are:

```yaml
receivers:
  prometheus:
    config:
      global:
        scrape_interval: 30s
      scrape_configs:
        - job_name: ec2-node-exporter
          static_configs:
            - targets: ["10.0.2.15:9100"]
              labels:
                environment: dev
                host: app-01

extensions:
  sigv4auth:
    region: us-east-1
    service: aps

exporters:
  prometheusremotewrite:
    endpoint: "https://aps-workspaces.us-east-1.amazonaws.com/workspaces/ws-REPLACE/api/v1/remote_write"
    auth:
      authenticator: sigv4auth

service:
  extensions: [sigv4auth]
  pipelines:
    metrics:
      receivers: [prometheus]
      exporters: [prometheusremotewrite]
```

The IP and workspace ID above are examples. Use the endpoint displayed for your AMP workspace. When the collector is running, open the AMP data source in Grafana Explore and run:

```promql
up{job="ec2-node-exporter"}
```

Expected value for the example host: `1`. If no series appears, check collector logs, Node Exporter access, the remote-write endpoint, Region, and the collector's IAM role.

## Part 4 — Add CloudWatch host metrics and logs

For guest memory, disk, and host logs, install the CloudWatch Agent on the EC2 instance. Use an EC2 instance profile with the CloudWatch Agent permissions; do not create access keys for the agent. Review and adjust [`config/cloudwatch-agent.json`](config/cloudwatch-agent.json) for your operating system. The included log file path is Ubuntu's `/var/log/syslog`; Amazon Linux commonly uses `/var/log/messages`.

After starting the agent, open **CloudWatch → Metrics → CWAgent** and check for the instance's memory and disk metrics. Open **CloudWatch → Log groups** and check the configured system log group. If no data arrives, verify the agent status, instance role, Region, and log file path.

## Part 5 — Add Kubernetes and database monitoring

### Amazon EKS / Kubernetes

Choose either path based on the question you want to answer:

- **Prometheus metrics in Grafana:** create an AMP managed scraper for your EKS cluster. The cluster endpoint must include private access, VPC DNS must be enabled, and the scraper needs at least two cluster subnets in two Availability Zones. The scraper sends Prometheus metrics to AMP without you operating a scraper VM.
- **AWS container telemetry:** install the Amazon CloudWatch Observability EKS add-on to collect Container Insights metrics/logs (and optional application signals) into CloudWatch.

You can use both paths when you need both Prometheus queries and CloudWatch logs/Container Insights. Avoid enabling duplicate collections until you know which metrics each path produces. EKS clusters, worker nodes, and telemetry ingestion can incur charges.

Useful Kubernetes dashboard panels:

| Operator question | Metric examples | Panel |
|---|---|---|
| Are nodes healthy? | `kube_node_status_condition{condition="Ready",status="true"}` in AMP; `cluster_failed_node_count` in CloudWatch Container Insights | Stat by cluster / table by node |
| Are pods restarting? | `sum by (namespace,pod) (increase(kube_pod_container_status_restarts_total[15m]))` in AMP | Table, sorted highest first |
| Are deployments missing replicas? | `sum by (namespace,deployment) (kube_deployment_status_replicas_unavailable)` | Stat and time series |
| Are containers near their resource requests/limits? | Container CPU and memory usage compared with Kubernetes resource request/limit metrics | Time series by namespace/workload |
| Are persistent volumes filling? | Persistent-volume capacity and available bytes from the Kubernetes metrics source | Gauge by namespace/claim |

Kubernetes metric names depend on the scraper and exporter setup. Confirm the series exist in AMP before building panels. Use Grafana dashboard variables for `cluster`, `namespace`, `node`, and `workload`.

### Amazon RDS / databases

RDS sends standard service metrics to CloudWatch. Add RDS log exports in the database's **Modify** settings if you need database error or slow-query logs in CloudWatch Logs. Use this CloudWatch metrics dashboard:

| Panel | CloudWatch metric examples | Unit |
|---|---|---|
| CPU utilization | `AWS/RDS: CPUUtilization` | Percent |
| Active connections | `AWS/RDS: DatabaseConnections` | Count |
| Storage remaining | `AWS/RDS: FreeStorageSpace` | Bytes |
| Memory available | `AWS/RDS: FreeableMemory` | Bytes |
| Read/write latency | `AWS/RDS: ReadLatency`, `AWS/RDS: WriteLatency` | Seconds |
| Read/write IOPS | `AWS/RDS: ReadIOPS`, `AWS/RDS: WriteIOPS` | Count/second |

For a self-managed PostgreSQL/MySQL database on EC2, install the matching Prometheus exporter and scrape it into AMP. RDS is a managed service; do not attempt to install Node Exporter inside the managed database. Database-specific query latency, locks, and replication lag depend on engine, enabled features, and exporter/CloudWatch integration.

## Dashboard layout examples

The mockup is a design example with made-up numbers. It is not a screenshot of an AWS account or live data.

![Illustrative monitoring dashboard design example](../server-monitoring-lab/docs/monitoring-dashboard-design-example.jpg)

Build one overview dashboard and separate drilldown dashboards. Start every dashboard with a small set of health indicators, then show trends, the worst affected resource, and logs or alarms for investigation.

| Dashboard | Top row | Middle panels | Bottom panels | Data source |
|---|---|---|---|---|
| AWS service overview | EC2 status checks, ALB healthy targets, RDS status, active alarms | EC2 CPU, ALB request/5xx rate, RDS CPU/connections/free storage | Recent CloudWatch log errors and alarm history | CloudWatch |
| Linux fleet | Reachable hosts, fleet CPU, memory pressure, disk risk | CPU/memory/disk/network by `host` | Host logs filtered by host and time | AMP + CloudWatch Logs |
| EKS cluster | Ready nodes, running/failed pods, unavailable replicas | Restarts, CPU/memory by namespace, API errors/latency | Kubernetes events and container logs | AMP + CloudWatch |
| Database | RDS CPU, connections, free storage, alarm state | Read/write latency, IOPS, throughput, replica lag where available | RDS error/slow-query logs when exported | CloudWatch |
| Delivery pipeline | Build success rate, queue depth, deployments today | Build duration, failure trend, agent capacity | Deployment and rollback events | Jenkins/application metrics + CloudWatch Logs |

### PromQL examples for an AMP panel

| What it shows | Query |
|---|---|
| EC2 exporter reachable | `up{job="ec2-node-exporter"}` |
| CPU busy by host | `100 * (1 - avg by (host) (rate(node_cpu_seconds_total{job="ec2-node-exporter",mode="idle"}[5m])))` |
| Available memory in GiB | `node_memory_MemAvailable_bytes{job="ec2-node-exporter"} / 1024^3` |
| Root filesystem used percent | `100 * (1 - node_filesystem_avail_bytes{job="ec2-node-exporter",mountpoint="/",fstype!~"tmpfs|overlay"} / node_filesystem_size_bytes{job="ec2-node-exporter",mountpoint="/",fstype!~"tmpfs|overlay"})` |
| Kubernetes pod restarts in 15 minutes | `sum by (namespace,pod) (increase(kube_pod_container_status_restarts_total[15m]))` |

Use a variable such as `host`, `cluster`, or `namespace`. Label each panel with a unit (`percent`, `bytes`, `seconds`, `requests/sec`) and use green, amber, and red thresholds consistently. Keep one panel focused on one question.

## Alerts and response examples

- **EC2 exporter stops responding:** alert on `up{job="ec2-node-exporter"} == 0`. Check the instance status, Node Exporter process, security group path, collector logs, and IAM permission.
- **RDS storage is low:** create a CloudWatch alarm on `AWS/RDS: FreeStorageSpace` with a threshold selected for the database size and workload. Check growth rate and retention before resizing.
- **ALB target errors rise:** graph target 5xx and healthy target count together. Then inspect application logs for the same time window.
- **EKS pods restart:** alert on a sustained increase in restart count, then inspect pod events and container logs by namespace/workload.

Choose an evaluation window and notification destination with the service owner. A dashboard helps investigate; it does not prove the cause of an incident by itself.

## Security checklist

- Keep Node Exporter and collector ports private. Allow `9100` only from the collector security group.
- Give the AMP writer role only the remote-write permissions needed for the workspace. Give the Grafana workspace read permissions for selected data sources.
- Give CloudWatch Agent an instance profile. Never commit access keys, passwords, account secrets, or private keys.
- Use Session Manager for administration where possible; avoid public inbound SSH and Grafana ports.
- Restrict Grafana workspace users and AWS data source scope to the accounts and Regions needed for the lab.
- Do not put passwords, tokens, customer data, or personal data into dashboard labels or log examples.

## Troubleshooting

| Symptom | First checks |
|---|---|
| Grafana opens, but no metrics appear | Check the selected Region, data source test, AMP workspace status, and whether the collector/scraper is running. |
| ADOT is running, but `up` is absent | Check the Node Exporter URL from the collector, AMP remote-write URL, SigV4 Region, and IAM permission. |
| EKS metrics are absent | Check the AMP scraper status, private cluster endpoint, VPC/subnets/security groups, and scraper configuration. |
| CloudWatch host metrics are missing | Check CloudWatch Agent status/config, instance profile, Region, and whether the `CWAgent` namespace appears. |
| RDS panel is empty | Check the selected DB instance dimension and use CloudWatch's actual metric name/unit for that engine. |
| Logs are missing | Check the CloudWatch log group, agent path, log group permissions, and whether log export is enabled for RDS. |

## Cleanup

When you finish the lab, remove only resources you created for this project:

1. Delete any AMP managed scraper created for EKS.
2. Stop/delete test EC2 instances and EKS/RDS resources if they were created only for the lab.
3. Delete the AMP workspace after confirming you no longer need its metrics.
4. Delete the Amazon Managed Grafana workspace if you no longer need the dashboards.
5. Remove CloudWatch log groups and any custom metrics or alarms created only for this lab.
6. Review AWS Budgets and Cost Explorer after cleanup for resources that still exist.

Deleting a Grafana dashboard does not necessarily delete its data source's stored metrics or log groups. Check each AWS service before cleanup.

## References

- [Amazon Managed Service for Prometheus getting started](https://docs.aws.amazon.com/prometheus/latest/userguide/AMP-getting-started.html)
- [AMP managed collectors for Amazon EKS](https://docs.aws.amazon.com/prometheus/latest/userguide/AMP-collector-how-to.html)
- [Send Prometheus metrics to AMP with ADOT](https://docs.aws.amazon.com/prometheus/latest/userguide/AMP-onboard-ingest-metrics-OpenTelemetry.html)
- [Amazon Managed Grafana overview](https://docs.aws.amazon.com/grafana/latest/userguide/what-is-Amazon-Managed-Service-Grafana.html)
- [Add AMP as a Managed Grafana data source](https://docs.aws.amazon.com/grafana/latest/userguide/AMP-adding-AWS-config.html)
- [Add CloudWatch as a Managed Grafana data source](https://docs.aws.amazon.com/grafana/latest/userguide/adding-CloudWatch-AWS-config.html)
- [CloudWatch Agent installation and configuration](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/Install-CloudWatch-Agent.html)
- [Monitor EKS with CloudWatch](https://docs.aws.amazon.com/eks/latest/userguide/cloudwatch.html)
- [RDS CloudWatch metrics](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/rds-metrics.html)
- [Systems Manager Session Manager](https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager.html)
- [AWS Budgets](https://docs.aws.amazon.com/cost-management/latest/userguide/budgets-managing-costs.html)
