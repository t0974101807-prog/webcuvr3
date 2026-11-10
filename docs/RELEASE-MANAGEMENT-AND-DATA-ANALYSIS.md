# Release management and data analysis

## Release history and administrator update flow

The **Phiên bản & cập nhật** page is restricted to administrators and directors. It reads release tags and notes from the GitHub Releases API for `GITHUB_REPOSITORY` (default: `t0974101807-prog/webcuvr3`), supports creating and editing releases, and tracks feature requests in the application database. New releases target `main`; tags must use semantic version format. Drafts and prereleases are visible to administrators but do not count as the latest stable version. For a private repository, configure a server-side `GITHUB_TOKEN` with repository read access; never put a token in browser storage or an application setting. If GitHub returns 404, verify the repository and token access. Release-list responses are cached for five minutes.

In local development, the application serves all configured ports from one Vite middleware instance. HMR WebSocket clients on alias ports connect through the primary `PORT`.

The current version comes from `APP_VERSION`, the npm lifecycle version, or the deployed `package.json` in that order. Tag releases with semantic versions and keep `package.json` version aligned with the deployed application. Publish feature notes in each GitHub Release body.

Configure these server-side credentials for management actions:

- `GITHUB_RELEASE_TOKEN`: fine-grained token scoped to this repository with **Contents: read and write** permission, used to create and update releases.
- `GITHUB_ACTIONS_TOKEN`: fine-grained token scoped to this repository with **Actions: read and write** permission, used to dispatch the deployment workflow and read its recent runs.
- `GITHUB_TOKEN` is optional and read-only; it supports release listing for private repositories without granting write permissions.

The deployment form dispatches `.github/workflows/deploy-vps.yml` from `main` with a pinned lowercase SHA-256 image digest and the selected `staging` or `production` environment. It does not execute commands in the application or bypass GitHub Environment approvals. Configure required reviewers, environment variables, and secrets in GitHub before use. Dispatch acceptance is only a queued workflow request—not proof that the deployment completed. Confirm success in the workflow run and its health/TLS checks.

## Uploaded data charts and spectrum

The **Phân tích dữ liệu** tool accepts CSV and XLSX files up to 10 MiB, 10,000 data rows, and 100 columns. It reads the first worksheet only and processes it in the browser; the file is not uploaded to the server or retained. Users select a numeric Y column and may select a numeric X/time column. Line, area, and bar charts and a configurable histogram (2–100 bins) are available.

FFT requires at least eight consecutive numeric samples and a correct positive sampling rate. If a selected numeric X/time column is strictly increasing and uniformly spaced, the tool derives the sampling rate assuming X is measured in seconds. If no time column is selected, enter the sampling rate in Hz. A selected nonuniform time axis or missing X/Y value blocks FFT; resample/normalize the series before uploading rather than relying on a manually entered rate. The spectrum is a one-sided, mean-removed, Hann-windowed amplitude spectrum; it is not a substitute for domain-specific calibration or scientific review.
