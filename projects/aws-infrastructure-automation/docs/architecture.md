# AWS lab architecture

## Network

- VPC: 10.20.0.0/16
- Public subnets: 10.20.1.0/24 and 10.20.2.0/24, each in a separate AZ
- Private subnets: 10.20.11.0/24 and 10.20.12.0/24, each in a separate AZ
- Public route table: default route to the Internet Gateway
- Private route tables: local VPC route only in the cost-conscious baseline

The EC2 demonstration instance is in the first public subnet. SSH ingress is restricted to the configured administrator /32 CIDR. HTTP is exposed for the demonstration web page.

## Identity and storage

The EC2 instance receives an instance profile with read-only access to the lab S3 bucket. The S3 bucket has public access blocked, server-side encryption enabled and versioning enabled.

## Production considerations

This is a learning architecture, not a production reference design. A production deployment should assess private workload placement, managed egress, VPC endpoints, centralized logging, flow logs, backup policies, patching, vulnerability management, stronger ingress controls, monitoring, alerting, encryption key policy and disaster recovery.
