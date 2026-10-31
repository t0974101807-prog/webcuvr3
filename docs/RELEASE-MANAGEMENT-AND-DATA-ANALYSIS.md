# Release management and data analysis

## Release history and administrator update flow

The administrator-only **Phiên bản & cập nhật** page reads release tags and notes from the GitHub Releases API for `t0974101807-prog/webcuvr3`. For a private repository, configure a server-side `GITHUB_TOKEN` with read-only access to repository contents/releases; never put the token in browser storage or an application setting. The API response is cached for five minutes and GitHub errors are shown instead of presenting a false success state.

The current version comes from `APP_VERSION`, the npm lifecycle version, or the deployed `package.json` in that order. Tag releases with semantic versions and keep `package.json` version aligned with the deployed application. Publish feature notes in each GitHub Release body.

The admin update button opens `.github/workflows/deploy-vps.yml` on GitHub. It does not execute commands in the application. The workflow accepts only the `main` ref, a pinned image digest, and the `staging` or `production` GitHub Environment. Configure required reviewers, environment variables, and secrets in GitHub before use. A deployment cannot be treated as complete until the protected workflow succeeds and its health/TLS checks pass.

## Uploaded data charts and spectrum

The **Phân tích dữ liệu** tool accepts CSV and XLSX files up to 10 MiB, 10,000 data rows, and 100 columns. It reads the first worksheet only and processes it in the browser; the file is not uploaded to the server or retained. Users select a numeric Y column and may select a numeric X/time column. Line, area, and bar charts and a configurable histogram (2–100 bins) are available.

FFT requires at least eight consecutive numeric samples and a correct positive sampling rate. If a selected numeric X/time column is strictly increasing and uniformly spaced, the tool derives the sampling rate assuming X is measured in seconds. If no time column is selected, enter the sampling rate in Hz. A selected nonuniform time axis or missing X/Y value blocks FFT; resample/normalize the series before uploading rather than relying on a manually entered rate. The spectrum is a one-sided, mean-removed, Hann-windowed amplitude spectrum; it is not a substitute for domain-specific calibration or scientific review.
