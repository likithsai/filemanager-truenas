# TrueNAS File Browser

A Node.js/Express API and React frontend for browsing private local homes. MongoDB stores account and share-link metadata; Redis is an optional cache.

The frontend supports a persisted light/dark theme and a sequential upload queue in a collapsible progress panel. Upload buttons open the native file picker directly, and additional file batches can be queued while uploads are running.

## TrueNAS compatibility

This deployment uses Docker Compose. It is intended for TrueNAS SCALE releases that provide Docker-based Apps or a supported Compose workflow. It is **not** a TrueNAS CORE plugin or an older Kubernetes-based Apps manifest. Confirm that your SCALE release accepts Compose-style services, health checks, bind mounts, and custom images before deploying.

The app listens on port `8088`. Create persistent datasets before starting it; Docker can otherwise create an ordinary directory when a host path is misspelled.

## Run with Docker Compose

To generate a TrueNAS Apps catalog source scaffold for this project:

```bash
npm run create:truenas-app
```

The scaffold is written to `truenas-catalog/ix-dev/community/truenas-filebrowser`. It is not installable until the image references and app templates are completed; see its README for next steps.

1. Create a dataset for MongoDB and select the dataset that should be browsable, for example:
   - `/mnt/tank/apps/filebrowser/db`
2. Create a `.env` file beside `docker-compose.yml` and use the actual absolute paths on your NAS:

   ```dotenv
   MONGO_DATA_PATH=/mnt/tank/apps/filebrowser/db
   DATA_PATH=/path/to/filebrowser/storage
   COOKIE_SECURE=false
   ```

   `DATA_PATH` is the host dataset mounted at `/data/storage`; `MONGO_DATA_PATH` separately controls MongoDB's persistent data. No SMB share or SMB credentials are configured by this application. The compose file defaults to `./local-data/db` and `./local-data/storage` for local development. Make sure those host paths exist and have suitable ACLs before deploying. MongoDB must be able to write to its data path, and the backend container needs read/write access to the storage dataset.

3. Use a SCALE-supported Compose workflow to validate the configuration, build the app images, and start the services:

   ```bash
   npm run build
   docker compose up -d
   docker compose ps
   ```

   If building on the NAS is not supported, build the `backend` and `frontend` images on a compatible machine and push them to a registry reachable by TrueNAS. TrueNAS SCALE systems are typically `linux/amd64`; when building on Apple Silicon, explicitly target that architecture:

   ```bash
   docker buildx build --platform linux/amd64 -t registry.example.com/your-user/truenas-filebrowser-backend:1 --push ./backend
   docker buildx build --platform linux/amd64 -t registry.example.com/your-user/truenas-filebrowser-frontend:1 --push ./frontend
   ```

   Configure the app YAML to use those image references instead of the `build:` entries. Set the storage bind-mount source to its absolute TrueNAS host path; do not rely on a workstation-relative path or its `.env` file being available there.
4. Open `http://<TRUENAS-IP>:8088`.

To export the custom images as an AMD64 archive for TrueNAS:

```bash
npm run export:docker
```

This creates `dist/truenas-filebrowser-linux-amd64.tar`. Copy it to TrueNAS, load it with `docker load -i truenas-filebrowser-linux-amd64.tar`, then start the Compose stack with `docker compose up -d --no-build`. MongoDB and Redis are pulled from their public images when needed; the archive contains the app's backend and frontend images only.

The frontend assets, including Tailwind CSS, are bundled into the image and do not require browser access to a CDN. Long uploads/downloads are allowed to pass through the frontend proxy.

## Accounts and storage access

The first account created from the sign-in screen becomes the administrator. The administrator can create and deactivate accounts; users can also sign themselves up as regular users. Usernames must be 3-32 letters, numbers, dots, underscores or hyphens; passwords must be 12-128 characters. Passwords are stored as scrypt hashes in MongoDB, not in source code or `.env`; sign-in sessions use HTTP-only, same-site cookies that expire after seven days.

Each account has an isolated local home at `/data/storage/users/<username>`. Files deleted from a private local home move to the user's recycle bin under `/data/storage/.recycle-bin` and remain there until restored, individually deleted, or manually emptied. Existing files directly under `/data/storage` are left untouched and are not shown in user homes; move or copy any files you want to keep into the desired user's directory yourself. Existing saved SMB connection credentials and links to those connections are removed during startup migration. Share URLs remain public bearer links; anyone with a link can download its file.

Keep the app port restricted to a trusted network and use HTTPS for broader access. Set `COOKIE_SECURE=true` when HTTPS is enabled. Protect the storage dataset and MongoDB with suitable ACLs and access controls.

## Troubleshooting

- Check `docker compose ps` and `docker compose logs backend mongo frontend` for startup and permission errors.
- Confirm that MongoDB is healthy, the storage host paths exist, and the backend can read and write `/data/storage`.
- If port `8088` is already in use, change the host-side port in the frontend `ports` mapping.
