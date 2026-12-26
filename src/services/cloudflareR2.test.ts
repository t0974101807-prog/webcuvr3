import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import {
  createCloudflareR2Store,
  getCloudflareR2Config,
  getCloudflareR2Key,
  isCloudflareR2Configured,
  toCloudflareR2Uri,
} from "./cloudflareR2";

const completeConfig = {
  CLOUDFLARE_R2_ACCOUNT_ID: "account123",
  CLOUDFLARE_R2_ACCESS_KEY_ID: "access-key",
  CLOUDFLARE_R2_SECRET_ACCESS_KEY: "secret-key",
  CLOUDFLARE_R2_BUCKET: "legalos-files",
};

test("R2 remains optional until all required settings are provided", () => {
  assert.equal(getCloudflareR2Config({}), null);
  assert.equal(isCloudflareR2Configured({}), false);
  assert.throws(
    () => getCloudflareR2Config({ CLOUDFLARE_R2_ACCOUNT_ID: "account123" }),
    /requires account ID, bucket, access key ID, and secret access key/,
  );
  assert.equal(isCloudflareR2Configured(completeConfig), true);
});

test("R2 object URIs reject traversal segments", () => {
  assert.equal(toCloudflareR2Uri("case-files/record-1/document.pdf"), "r2://case-files/record-1/document.pdf");
  assert.equal(getCloudflareR2Key("r2://case-files/record-1/document.pdf"), "case-files/record-1/document.pdf");
  assert.equal(getCloudflareR2Key("/uploads/document.pdf"), null);
  assert.throws(() => toCloudflareR2Uri("case-files/../private.pdf"), /object key is invalid/);
  assert.throws(() => getCloudflareR2Key("r2://case-files/../../private.pdf"), /object URI is invalid/);
});

test("R2 store sends scoped put, get, and delete commands", async () => {
  const commands: unknown[] = [];
  const store = createCloudflareR2Store({
    accountId: "account123",
    accessKeyId: "access-key",
    secretAccessKey: "secret-key",
    bucket: "legalos-files",
  }, {
    async send(command: unknown) {
      commands.push(command);
      if (command instanceof GetObjectCommand) {
        return { Body: { transformToByteArray: async () => new Uint8Array([111, 107]) } };
      }
      return {};
    },
  } as any);

  await store.put("case-files/case-1/document.pdf", Buffer.from("file"), "application/pdf");
  assert.equal((await store.get("case-files/case-1/document.pdf")).toString(), "ok");
  await store.delete("case-files/case-1/document.pdf");

  assert.ok(commands[0] instanceof PutObjectCommand);
  assert.ok(commands[1] instanceof GetObjectCommand);
  assert.ok(commands[2] instanceof DeleteObjectCommand);
  assert.deepEqual(commands.map((command: any) => command.input.Bucket), [
    "legalos-files",
    "legalos-files",
    "legalos-files",
  ]);
});