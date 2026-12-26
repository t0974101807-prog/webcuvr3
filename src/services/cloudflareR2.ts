import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";

const R2_URI_PREFIX = "r2://";

export interface CloudflareR2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
}

type R2Client = Pick<S3Client, "send">;

export function getCloudflareR2Config(environment: NodeJS.ProcessEnv = process.env): CloudflareR2Config | null {
  if (environment.APP_MODE === "simulation" || environment.CLOUDFLARE_R2_ENABLED === "false") return null;
  const config = {
    accountId: environment.CLOUDFLARE_R2_ACCOUNT_ID?.trim() || "",
    accessKeyId: environment.CLOUDFLARE_R2_ACCESS_KEY_ID?.trim() || "",
    secretAccessKey: environment.CLOUDFLARE_R2_SECRET_ACCESS_KEY?.trim() || "",
    bucket: environment.CLOUDFLARE_R2_BUCKET?.trim() || "",
  };
  const configuredValues = Object.values(config).filter(Boolean).length;

  if (configuredValues === 0) return null;
  if (configuredValues !== Object.keys(config).length) {
    throw new Error("Cloudflare R2 requires account ID, bucket, access key ID, and secret access key.");
  }
  if (!/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(config.bucket)) {
    throw new Error("Cloudflare R2 bucket name is invalid.");
  }

  return config;
}

export function isCloudflareR2Configured(environment: NodeJS.ProcessEnv = process.env): boolean {
  return getCloudflareR2Config(environment) !== null;
}

export function toCloudflareR2Uri(key: string): string {
  const normalizedKey = key.replace(/^\/+/, "");
  if (!normalizedKey || normalizedKey.split("/").some((part) => part === ".." || part === ".")) {
    throw new Error("Cloudflare R2 object key is invalid.");
  }
  return `${R2_URI_PREFIX}${normalizedKey}`;
}

export function getCloudflareR2Key(uri: string): string | null {
  if (!uri.startsWith(R2_URI_PREFIX)) return null;
  const key = uri.slice(R2_URI_PREFIX.length);
  if (!key || key.startsWith("/") || key.split("/").some((part) => part === ".." || part === ".")) {
    throw new Error("Cloudflare R2 object URI is invalid.");
  }
  return key;
}

async function bodyToBuffer(body: unknown): Promise<Buffer> {
  if (body && typeof (body as { transformToByteArray?: unknown }).transformToByteArray === "function") {
    return Buffer.from(await (body as { transformToByteArray: () => Promise<Uint8Array> }).transformToByteArray());
  }
  if (body && typeof (body as AsyncIterable<Uint8Array>)[Symbol.asyncIterator] === "function") {
    const chunks: Buffer[] = [];
    for await (const chunk of body as AsyncIterable<Uint8Array | string>) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  }
  throw new Error("Cloudflare R2 returned an unreadable object body.");
}

export function createCloudflareR2Store(config: CloudflareR2Config, client: R2Client) {
  return {
    async put(key: string, body: Buffer, contentType = "application/octet-stream"): Promise<void> {
      await client.send(new PutObjectCommand({
        Bucket: config.bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
      }));
    },
    async get(key: string): Promise<Buffer> {
      const result = await client.send(new GetObjectCommand({ Bucket: config.bucket, Key: key }));
      return bodyToBuffer(result?.Body);
    },
    async delete(key: string): Promise<void> {
      await client.send(new DeleteObjectCommand({ Bucket: config.bucket, Key: key }));
    },
  };
}

let cachedStore: ReturnType<typeof createCloudflareR2Store> | null = null;

export function getCloudflareR2Store() {
  const config = getCloudflareR2Config();
  if (!config) return null;
  if (cachedStore) return cachedStore;

  const client = new S3Client({
    region: "auto",
    endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
  });
  cachedStore = createCloudflareR2Store(config, client);
  return cachedStore;
}