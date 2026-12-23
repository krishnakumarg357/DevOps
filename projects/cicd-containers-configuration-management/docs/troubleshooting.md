# CI/CD lab troubleshooting

| Symptom | Checks |
|---|---|
| Docker build fails | Check build context, Dockerfile path, COPY source paths and daemon status |
| Container exits | Inspect docker logs and docker inspect; verify app binds to 0.0.0.0 |
| ImagePullBackOff | Check image name/tag, registry access, imagePullSecrets and cluster network |
| CrashLoopBackOff | Use kubectl logs and kubectl describe pod; check command, config and probes |
| Service has no endpoints | Compare Service selector with Pod labels; inspect targetPort |
| Jenkins cannot use Docker | Verify agent permissions and Docker socket access; avoid exposing an unrestricted socket |
| Jenkins cannot deploy | Verify kubeconfig/identity, namespace RBAC, cluster reachability and context |
| Ansible SSH failure | Verify host, user, key path, file permissions, network and sshd |

Useful commands:

```bash
docker ps -a
docker logs CONTAINER
kubectl get pods -o wide
kubectl describe pod POD_NAME
kubectl logs POD_NAME --previous
kubectl get endpointslices
kubectl rollout status deployment/devops-demo
ansible all -i inventory.ini -m ping -vvv
```

Redact tokens, kubeconfig contents, private keys and sensitive host information before sharing logs.
