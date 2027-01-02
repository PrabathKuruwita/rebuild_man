# Backups: check, download, restore

Every night at 2:00 (Sri Lanka time) the server saves the database and all uploaded
files. The same happens before every deployment. Backups are kept for 14 days, and the
newest 7 are always kept.

**The backups are on the same server as the website.** They help after a mistake or a bad
deployment, but not if the server or its disk is lost. Download one regularly, for
example every week, and store it somewhere private: it contains personal data.

Run these commands where `kubectl` is connected to the NeedMap server, for example in an
SSH session on the server. Check the connection first. It must list `backend`,
`frontend` and `postgres`:

```bash
kubectl get pods -n rikili001
```

## Check that backups work

```bash
kubectl get cronjob backup -n rikili001
kubectl get jobs -n rikili001
```

`LAST SCHEDULE` should be less than a day ago and the newest job should say `Complete`.

## Make a backup now

```bash
kubectl create job backup-manual-1 --from=cronjob/backup -n rikili001
kubectl wait --for=condition=complete job/backup-manual-1 -n rikili001 --timeout=300s
kubectl logs job/backup-manual-1 -n rikili001
```

Use a new name the next time (`backup-manual-2`, ...).

## Open the backup tools

Downloading and restoring need a temporary pod:

```bash
kubectl apply -f k8s/backup-tools.yaml
kubectl wait --for=condition=Ready pod/backup-tools -n rikili001 --timeout=60s
kubectl exec backup-tools -n rikili001 -- ls -1 /backups
```

The last command lists the backups, for example `2027-01-31_020000`.

## Download a backup

```bash
kubectl cp rikili001/backup-tools:/backups/2027-01-31_020000 ./2027-01-31_020000
```

Then [close the tools](#close-the-backup-tools).

## Restore a backup

This puts the whole website back to the moment of the backup. **Everything entered after
that moment disappears from the website.** Make a backup of the current state first.

1. Stop the backend. The website shows errors until step 3.

   ```bash
   kubectl scale deployment/backend -n rikili001 --replicas=0
   kubectl wait --for=delete pod -l app=backend -n rikili001 --timeout=60s
   ```

2. Restore, with the name of your backup:

   ```bash
   kubectl exec backup-tools -n rikili001 -- bash /scripts/restore.sh 2027-01-31_020000
   ```

   If this fails, the current database has not been changed.

3. Start the backend again, also if step 2 failed:

   ```bash
   kubectl scale deployment/backend -n rikili001 --replicas=1
   kubectl rollout status deployment/backend -n rikili001
   ```

4. Check the website, then [close the tools](#close-the-backup-tools).

The database from before the restore is kept under the name printed in step 2. When you
are sure you no longer need it, delete it with that name:

```bash
kubectl exec postgres-0 -n rikili001 -- dropdb -U postgres rebuild_db_before_20270131093000
```

To restore a backup that you downloaded earlier, first copy it back:

```bash
kubectl cp ./2027-01-31_020000 rikili001/backup-tools:/backups/2027-01-31_020000
```

## Close the backup tools

```bash
kubectl delete -f k8s/backup-tools.yaml
```

## Never delete these

Deleting one of these storage claims deletes its data for good:

| Claim | Contains |
|-------|----------|
| `postgres-pvc` | the database |
| `backend-media` | uploaded documents, letters and photos |
| `backups` | all backups |

Deleting the namespace `rikili001` deletes all three.
