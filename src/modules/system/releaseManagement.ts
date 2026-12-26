export interface GitHubRelease {
  tagName: string;
  name: string;
  body: string;
  htmlUrl: string;
  publishedAt: string | null;
  draft: boolean;
  prerelease: boolean;
}

export type FeatureRequestStatus = "proposed" | "accepted" | "in_progress" | "shipped" | "declined";
export type FeatureRequestPriority = "low" | "normal" | "high" | "urgent";

export interface FeatureRequestInput {
  title: string;
  description: string;
  priority: FeatureRequestPriority;
  plannedVersion: string;
}

export interface ReleaseInput {
  tagName: string;
  name: string;
  body: string;
  draft: boolean;
  prerelease: boolean;
}

function inputRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Request data must be an object.");
  }
  return value as Record<string, unknown>;
}

function boundedText(value: unknown, field: string, maxLength: number, required = false): string {
  if (typeof value !== "string") {
    if (!required && (value === undefined || value === null)) return "";
    throw new Error(`${field} must be text.`);
  }
  const normalized = value.trim();
  if ((required && !normalized) || normalized.length > maxLength) {
    throw new Error(`${field} must be ${required ? "non-empty and " : ""}at most ${maxLength} characters.`);
  }
  return normalized;
}

export function validateFeatureRequestInput(value: unknown): FeatureRequestInput {
  const input = inputRecord(value);
  const title = boundedText(input.title, "Title", 160, true);
  const description = boundedText(input.description, "Description", 5000, true);
  const priority = input.priority ?? "normal";
  if (!["low", "normal", "high", "urgent"].includes(String(priority))) {
    throw new Error("Priority is invalid.");
  }
  const plannedVersion = boundedText(input.plannedVersion, "Planned version", 40);
  if (plannedVersion && !/^v?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(plannedVersion)) {
    throw new Error("Planned version must use semantic version format, for example v1.2.0.");
  }
  return { title, description, priority: priority as FeatureRequestPriority, plannedVersion };
}

export function validateFeatureRequestUpdate(value: unknown): {
  status: FeatureRequestStatus;
  plannedVersion: string;
  reviewNote: string;
} {
  const input = inputRecord(value);
  const status = input.status;
  if (!["proposed", "accepted", "in_progress", "shipped", "declined"].includes(String(status))) {
    throw new Error("Feature request status is invalid.");
  }
  const plannedVersion = boundedText(input.plannedVersion, "Planned version", 40);
  if (plannedVersion && !/^v?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(plannedVersion)) {
    throw new Error("Planned version must use semantic version format, for example v1.2.0.");
  }
  return {
    status: status as FeatureRequestStatus,
    plannedVersion,
    reviewNote: boundedText(input.reviewNote, "Review note", 1000),
  };
}

export function validateReleaseInput(value: unknown): ReleaseInput {
  const input = inputRecord(value);
  const tagName = boundedText(input.tagName, "Tag", 100, true);
  if (!/^v?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(tagName)) {
    throw new Error("Tag must use semantic version format, for example v1.2.0.");
  }
  const name = boundedText(input.name, "Release title", 200, true);
  const body = boundedText(input.body, "Release notes", 20_000);
  if (typeof input.draft !== "boolean" || typeof input.prerelease !== "boolean") {
    throw new Error("Draft and prerelease flags must be booleans.");
  }
  return { tagName, name, body, draft: input.draft, prerelease: input.prerelease };
}

export function validateDeploymentInput(value: unknown): { environment: "staging" | "production"; imageDigest: string } {
  const input = inputRecord(value);
  if (input.environment !== "staging" && input.environment !== "production") {
    throw new Error("Deployment environment must be staging or production.");
  }
  if (typeof input.imageDigest !== "string" || !/^sha256:[0-9a-f]{64}$/.test(input.imageDigest.trim())) {
    throw new Error("Image digest must be a lowercase sha256 digest.");
  }
  return { environment: input.environment, imageDigest: input.imageDigest.trim() };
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

    return [{
      tagName: item.tag_name.slice(0, 100),
      name: (typeof item.name === "string" && item.name.trim() ? item.name : item.tag_name).slice(0, 200),
      body: typeof item.body === "string" ? item.body.slice(0, 20_000) : "",
      htmlUrl: releaseUrl.toString(),
      publishedAt: typeof item.published_at === "string" ? item.published_at : null,
      draft: item.draft,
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

export function summarizeReleaseNotes(body: string, maxLength = 180): string {
  const firstDescription = body
    .split(/\r?\n/)
    .map(line => line.trim())
    .find(line => line && !/^#{1,6}\s/.test(line) && !/^[-*_]{3,}$/.test(line));

  if (!firstDescription) return "";

  const summary = firstDescription
    .replace(/^[-*+]\s+/, "")
    .replace(/^>\s?/, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[`*_~]/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (summary.length <= maxLength) return summary;
  return `${summary.slice(0, Math.max(0, maxLength - 1)).trimEnd()}…`;
}
