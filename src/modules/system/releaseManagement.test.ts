import assert from "node:assert/strict";
import test from "node:test";
import {
  compareVersions,
  parseGitHubReleases,
  summarizeReleaseNotes,
  validateDeploymentInput,
  validateFeatureRequestInput,
  validateFeatureRequestUpdate,
  validateReleaseInput,
  validateGitHubRepository,
} from "./releaseManagement";

test("validates repository names and GitHub release metadata", () => {
  assert.equal(validateGitHubRepository("t0974101807-prog/webcuvr3"), "t0974101807-prog/webcuvr3");
  assert.throws(() => validateGitHubRepository("https://example.com/repo"), /owner\/repository/);
  assert.deepEqual(parseGitHubReleases([{
    tag_name: "v1.2.0",
    name: "Release 1.2",
    body: "Feature notes",
    html_url: "https://github.com/t0974101807-prog/webcuvr3/releases/tag/v1.2.0",
    published_at: "2026-01-01T00:00:00Z",
    prerelease: false,
    draft: false,
  }], "t0974101807-prog/webcuvr3"), [{
    tagName: "v1.2.0",
    name: "Release 1.2",
    body: "Feature notes",
    htmlUrl: "https://github.com/t0974101807-prog/webcuvr3/releases/tag/v1.2.0",
    publishedAt: "2026-01-01T00:00:00Z",
    draft: false,
    prerelease: false,
  }]);
  assert.deepEqual(parseGitHubReleases([{
    tag_name: "v1.3.0",
    name: null,
    body: null,
    html_url: "https://github.com/t0974101807-prog/webcuvr3/releases/tag/v1.3.0",
    published_at: null,
    prerelease: false,
    draft: true,
  }], "t0974101807-prog/webcuvr3"), [{
    tagName: "v1.3.0",
    name: "v1.3.0",
    body: "",
    htmlUrl: "https://github.com/t0974101807-prog/webcuvr3/releases/tag/v1.3.0",
    publishedAt: null,
    draft: true,
    prerelease: false,
  }]);
});

test("rejects malformed and foreign-repository release entries", () => {
  assert.throws(() => parseGitHubReleases({}, "owner/repo"), /invalid shape/);
  assert.throws(() => parseGitHubReleases([{}], "owner/repo"), /missing required/);
  assert.throws(() => parseGitHubReleases([{
    tag_name: "v1.2.0",
    name: "Release",
    body: "",
    html_url: "https://example.com/owner/repo/releases/tag/v1.2.0",
    published_at: null,
    prerelease: false,
    draft: false,
  }], "owner/repo"), /outside the configured repository/);
});

test("compares semantic versions including prereleases", () => {
  assert.equal(compareVersions("v1.2.0", "1.1.9"), 1);
  assert.equal(compareVersions("1.2.0-rc.1", "1.2.0"), -1);
  assert.equal(compareVersions("1.2.0-rc.2", "1.2.0-rc.10"), -1);
  assert.equal(compareVersions("latest", "1.2.0"), null);
});

test("summarizes release notes as a concise first change description", () => {
  assert.equal(
    summarizeReleaseNotes("## Cập nhật\n- Tối ưu thông báo và bổ sung lịch sử phiên bản.\n\nChi tiết khác."),
    "Tối ưu thông báo và bổ sung lịch sử phiên bản.",
  );
  assert.equal(summarizeReleaseNotes(`Cải tiến giao diện ${"a".repeat(200)}`).length, 180);
  assert.equal(summarizeReleaseNotes("## Changelog\n\n"), "");
});

test("validates release drafts and rejects invalid semantic version tags", () => {
  assert.deepEqual(validateReleaseInput({
    tagName: "v1.2.0",
    name: "Release 1.2.0",
    body: "New feature",
    draft: true,
    prerelease: false,
  }), {
    tagName: "v1.2.0",
    name: "Release 1.2.0",
    body: "New feature",
    draft: true,
    prerelease: false,
  });
  assert.throws(() => validateReleaseInput({
    tagName: "latest",
    name: "Release",
    body: "",
    draft: false,
    prerelease: false,
  }), /semantic version/);
});

test("validates feature request creation and workflow updates", () => {
  assert.deepEqual(validateFeatureRequestInput({
    title: "Add dashboard filter",
    description: "Filter reports by date.",
    priority: "high",
  }), {
    title: "Add dashboard filter",
    description: "Filter reports by date.",
    priority: "high",
    plannedVersion: "",
  });
  assert.deepEqual(validateFeatureRequestUpdate({
    status: "accepted",
    plannedVersion: "v1.3.0",
    reviewNote: "Approved for planning.",
  }), {
    status: "accepted",
    plannedVersion: "v1.3.0",
    reviewNote: "Approved for planning.",
  });
  assert.throws(() => validateFeatureRequestInput({
    title: "   ",
    description: "Description",
  }), /non-empty/);
  assert.throws(() => validateFeatureRequestUpdate({
    status: "running arbitrary task",
    plannedVersion: "",
    reviewNote: "",
  }), /status is invalid/);
});

test("accepts only protected deployment environments and pinned image digests", () => {
  assert.deepEqual(validateDeploymentInput({
    environment: "staging",
    imageDigest: `sha256:${"a".repeat(64)}`,
  }), {
    environment: "staging",
    imageDigest: `sha256:${"a".repeat(64)}`,
  });
  assert.throws(() => validateDeploymentInput({
    environment: "production; arbitrary",
    imageDigest: `sha256:${"a".repeat(64)}`,
  }), /environment must be/);
  assert.throws(() => validateDeploymentInput({
    environment: "production",
    imageDigest: "latest",
  }), /lowercase sha256/);
});
