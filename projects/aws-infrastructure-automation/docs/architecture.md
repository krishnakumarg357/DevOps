# AWS Infrastructure Architecture — Detailed Guide

This document explains the logical design implemented by the Terraform lab. Mermaid diagrams render directly in GitHub.

## 1. System context

```mermaid
flowchart LR
  Engineer[Engineer workstation] -->|Git commit and push| Repo[GitHub repository]
  Repo -->|Webhook or SCM trigger| Jenkins[Jenkins agent]
  Jenkins --> Fmt[Format and validate]
  Fmt --> Plan[Terraform plan]
  Plan --> Approval{Manual approval}
  Approval -->|Approved| Apply[Terraform apply]
  Apply --> AWS[AWS account]
  Py[Python and Boto3] -->|Read-only API calls| AWS
  AWS --> Report[Inventory report]
```

Terraform owns infrastructure provisioning. Jenkins orchestrates checks and controlled execution. Boto3 is a separate read-only inventory exercise; it does not replace Terraform state or become a second infrastructure owner.

## 2. VPC network topology

```mermaid
flowchart TB
  Internet((Internet)) --> IGW[Internet Gateway]
  subgraph Region["AWS Region"]
    subgraph VPC["VPC 10.20.0.0/16"]
      subgraph AZ1["Availability Zone 1"]
        Pub1["Public subnet 10.20.1.0/24"]
        Priv1["Private subnet 10.20.11.0/24"]
      end
      subgraph AZ2["Availability Zone 2"]
        Pub2["Public subnet 10.20.2.0/24"]
        Priv2["Private subnet 10.20.12.0/24"]
      end
      PublicRT["Public route table: local + default to IGW"]
      PrivateRT1["Private route table 1: local only"]
      PrivateRT2["Private route table 2: local only"]
      EC2["EC2 demo instance + Nginx"]
      SG["Security group: SSH from admin /32; HTTP demo"]
      Pub1 --> EC2
      EC2 --- SG
      Pub1 --- PublicRT
      Pub2 --- PublicRT
      Priv1 --- PrivateRT1
      Priv2 --- PrivateRT2
    end
  end
  IGW --> PublicRT
```

The VPC-local route is created automatically by AWS. The private route tables have no NAT route in the starter configuration. The second public subnet exists to practice multi-AZ network design; the demo EC2 instance is deployed only in the first public subnet.

| Component | CIDR / configuration | Purpose |
|---|---|---|
| VPC | 10.20.0.0/16 | Isolated network |
| Public subnet A | 10.20.1.0/24 | Demo EC2 |
| Public subnet B | 10.20.2.0/24 | Second-AZ public network |
| Private subnet A | 10.20.11.0/24 | Private workload space |
| Private subnet B | 10.20.12.0/24 | Private workload space |
| Public default route | 0.0.0.0/0 to Internet Gateway | Public subnet internet route |
| Private default route | None in baseline | No internet egress; avoids NAT charges |

## 3. HTTP request path

```mermaid
sequenceDiagram
  participant Client as Administrator browser
  participant IGW as Internet Gateway
  participant RT as Public route table
  participant SG as EC2 security group
  participant EC2 as EC2 and Nginx
  Client->>IGW: HTTP request to public IPv4
  IGW->>RT: Route into VPC
  RT->>SG: Traffic reaches instance ENI
  SG->>EC2: Allow TCP/80
  EC2-->>Client: Nginx HTTP response
```

SSH uses the same network path but is allowed only when the source address matches the configured administrator IPv4 /32. Security groups are stateful, so return traffic for allowed connections is automatically permitted.

## 4. IAM role and S3 access path

```mermaid
flowchart TD
  EC2[EC2 instance] --> Profile[Instance profile]
  Profile --> Role[IAM role]
  Role --> Policy[Least-privilege policy]
  Policy -->|s3:ListBucket| Bucket[S3 lab bucket]
  Policy -->|s3:GetObject| Objects[Objects in bucket]
  Bucket --> Controls[Public access block + encryption + versioning]
```

The EC2 workload receives temporary credentials through its instance profile. Do not create long-lived access keys on the instance. The example role is limited to listing and reading the lab bucket.

## 5. Terraform lifecycle

```mermaid
flowchart TD
  HCL[Terraform configuration] --> Init[terraform init]
  Init --> Fmt[terraform fmt]
  Fmt --> Validate[terraform validate]
  Validate --> Plan[terraform plan]
  Plan --> Review{Review proposed changes}
  Review -->|Unexpected| Edit[Fix configuration]
  Edit --> Plan
  Review -->|Approved| Apply[terraform apply]
  Apply --> State[State maps config to resources]
  State --> Drift[Later plan detects drift]
  Drift --> Review
  Apply --> Destroy[terraform destroy when lab ends]
```

Terraform state is sensitive operational data. Protect access, enable state versioning for a remote backend, and use state locking supported by the Terraform version and backend configuration. Never commit state files.

## 6. Jenkins change-control flow

```mermaid
flowchart LR
  PR[Pull request] --> Checks[fmt + validate]
  Checks --> Plan[Plan output]
  Plan --> Review[Peer review]
  Review --> Merge[Protected main branch]
  Merge --> Approval[Manual apply approval]
  Approval --> Apply[Terraform apply]
  Apply --> Verify[Verify AWS resources]
```

A production pipeline should publish the plan for review, use a separate deployment identity, enforce branch protections, and prevent untrusted pull-request code from accessing cloud credentials.

## 7. Extension exercises

1. Add VPC Flow Logs and send them to a protected log destination.
2. Add an S3 gateway endpoint and compare private access with NAT egress.
3. Add a NAT Gateway only after estimating hourly and data-processing costs.
4. Move the demo EC2 instance into a private subnet and use Systems Manager Session Manager for administration.
5. Add CloudWatch metrics and alarms.
6. Create a separate Terraform bootstrap stack for remote state.
7. Add automated policy checks and secret scanning to the Jenkins/Git workflow.

## 8. Diagram accuracy notes

These diagrams describe the starter repository and logical traffic paths. Always verify actual route-table associations, network interfaces, security-group rules, IAM policies and resource state in AWS. A diagram is documentation, not proof that a deployment succeeded.
