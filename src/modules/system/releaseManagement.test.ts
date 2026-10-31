import assert from "node:assert/strict";
import test from "node:test";
import {
  compareVersions,
  parseGitHubReleases,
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
  }], "t0974101807-prog/webcuvr3"), []);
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
