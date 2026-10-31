export interface GitHubRelease {
  tagName: string;
  name: string;
  body: string;
  htmlUrl: string;
  publishedAt: string | null;
  prerelease: boolean;
}

export function validateGitHubRepository(value: string): string {
  const repository = value.trim();
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository)) {
    throw new Error("GitHub repository must use owner/repository format.");
  }
  return repository;
}

export function parseGitHubReleases(payload: unknown, repository: string): GitHubRelease[] {
  const safeRepository = validateGitHubRepository(repository);
  if (!Array.isArray(payload) || payload.length > 20) {
    throw new Error("GitHub releases response has an invalid shape.");
  }

  return payload.flatMap((release: unknown) => {
    if (!release || typeof release !== "object") {
      throw new Error("GitHub release entry is invalid.");
    }
    const item = release as Record<string, unknown>;
    if (
      typeof item.tag_name !== "string"
      || !item.tag_name.trim()
      || (item.name !== null && typeof item.name !== "string")
      || typeof item.html_url !== "string"
      || typeof item.prerelease !== "boolean"
      || typeof item.draft !== "boolean"
      || (item.body !== null && typeof item.body !== "string")
      || (item.published_at !== null && typeof item.published_at !== "string")
    ) {
      throw new Error("GitHub release entry is missing required fields.");
    }

    const releaseUrl = new URL(item.html_url);
    if (
      releaseUrl.protocol !== "https:"
      || releaseUrl.hostname !== "github.com"
      || !releaseUrl.pathname.startsWith(`/${safeRepository}/releases/tag/`)
    ) {
      throw new Error("GitHub release URL is outside the configured repository.");
    }

    if (item.draft) return [];
    return [{
      tagName: item.tag_name.slice(0, 100),
      name: (typeof item.name === "string" && item.name.trim() ? item.name : item.tag_name).slice(0, 200),
      body: typeof item.body === "string" ? item.body.slice(0, 20_000) : "",
      htmlUrl: releaseUrl.toString(),
      publishedAt: typeof item.published_at === "string" ? item.published_at : null,
      prerelease: item.prerelease,
    }];
  });
}

export function compareVersions(left: string, right: string): number | null {
  const parse = (value: string) => {
    const match = value.trim().replace(/^v/i, "").match(
      /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/,
    );
    if (!match) return null;
    return {
      numbers: [Number(match[1]), Number(match[2]), Number(match[3])],
      prerelease: match[4]?.split(".") || [],
    };
  };
  const first = parse(left);
  const second = parse(right);
  if (!first || !second) return null;

  for (let index = 0; index < first.numbers.length; index += 1) {
    if (first.numbers[index] !== second.numbers[index]) {
      return first.numbers[index] > second.numbers[index] ? 1 : -1;
    }
  }
  if (!first.prerelease.length || !second.prerelease.length) {
    return first.prerelease.length === second.prerelease.length ? 0 : first.prerelease.length ? -1 : 1;
  }
  for (let index = 0; index < Math.max(first.prerelease.length, second.prerelease.length); index += 1) {
    const leftPart = first.prerelease[index];
    const rightPart = second.prerelease[index];
    if (leftPart === undefined || rightPart === undefined) {
      return leftPart === rightPart ? 0 : leftPart === undefined ? -1 : 1;
    }
    if (leftPart === rightPart) continue;
    const leftNumber = /^\d+$/.test(leftPart) ? Number(leftPart) : null;
    const rightNumber = /^\d+$/.test(rightPart) ? Number(rightPart) : null;
    if (leftNumber !== null && rightNumber !== null) return leftNumber > rightNumber ? 1 : -1;
    if (leftNumber !== null) return -1;
    if (rightNumber !== null) return 1;
    return leftPart > rightPart ? 1 : -1;
  }
  return 0;
}
