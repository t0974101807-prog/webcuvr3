import { EventEmitter } from "node:events";

export type DomainRecordChange = {
  action: "upsert" | "delete";
  domain: string;
  id: string;
  data?: unknown;
  timestamp: string;
};

export type DomainRecordChangeInput = Omit<DomainRecordChange, "timestamp" | "action" | "domain" | "id"> & {
  action: string;
  domain: string;
  id: string | number | bigint;
};

const canonicalDomain = (value: string) => value.trim().toLowerCase();
const canonicalId = (value: string | number | bigint) => String(value).trim();
const canonicalAction = (value: string): DomainRecordChange["action"] => {
  const action = value.trim().toLowerCase();
  if (action !== "upsert" && action !== "delete") {
    throw new Error(`Unsupported domain record action: ${value}`);
  }
  return action;
};

export const domainRecordEvents = new EventEmitter();

export const emitDomainRecordChange = (change: DomainRecordChangeInput) => {
  const action = canonicalAction(change.action);
  const domain = canonicalDomain(change.domain);
  const id = canonicalId(change.id);
  if (!domain || !id) {
    throw new Error("Domain record changes require a non-empty domain and id.");
  }

  const payload: DomainRecordChange = {
    action,
    domain,
    id,
    timestamp: new Date().toISOString(),
  };
  if (change.data !== undefined) {
    payload.data = change.data;
  }

  domainRecordEvents.emit("changed", payload);
  return payload;
};
