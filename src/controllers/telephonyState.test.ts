import assert from "node:assert/strict";
import { test } from "node:test";
import {
  getCallControlOutcome,
  getInitialCallUiState,
  isTerminalTelephonyStatus,
  isValidDtmfDigit,
  normalizeTelephonyCallStatus,
  shouldApplyTelephonyCallStatus,
} from "./telephonyState";

test("normalizes gateway call lifecycle states without inventing connected states", () => {
  assert.equal(normalizeTelephonyCallStatus("ringing"), "RINGING");
  assert.equal(normalizeTelephonyCallStatus("answered"), "CONNECTED");
  assert.equal(normalizeTelephonyCallStatus("no_answer"), "MISSED");
  assert.equal(normalizeTelephonyCallStatus("unknown"), null);
  assert.equal(isTerminalTelephonyStatus("CONNECTED"), false);
  assert.equal(isTerminalTelephonyStatus("MISSED"), true);
});

test("accepts only single DTMF digits supported by phone keypads", () => {
  for (const digit of ["0", "1", "9", "*", "#"]) {
    assert.equal(isValidDtmfDigit(digit), true);
  }

  for (const value of ["", "12", "A", " ", null, 1]) {
    assert.equal(isValidDtmfDigit(value), false);
  }
});

test("does not confirm an answer when the gateway reports a terminal call status", () => {
  assert.equal(getCallControlOutcome("answer", false, "MISSED"), "ended");
  assert.equal(getCallControlOutcome("answer", false, "FAILED"), "ended");
});

test("waits for the gateway callback when answer or decline remains pending", () => {
  assert.equal(getCallControlOutcome("answer", true, "RINGING"), "pending");
  assert.equal(getCallControlOutcome("decline", true, undefined), "pending");
  assert.equal(getCallControlOutcome("decline", false, "REJECTED"), "ended");
});

test("maps synchronous gateway call status to a valid phone UI state", () => {
  assert.equal(getInitialCallUiState("ringing"), "ringing");
  assert.equal(getInitialCallUiState("answered"), "connected");
  assert.equal(getInitialCallUiState("busy"), "failed");
  assert.equal(getInitialCallUiState("ended"), "idle");
  assert.equal(getInitialCallUiState("dispatched"), "dialing");
});

test("ignores out-of-order gateway statuses that would regress an active call", () => {
  assert.equal(shouldApplyTelephonyCallStatus("RINGING", "DIALING"), false);
  assert.equal(shouldApplyTelephonyCallStatus("CONNECTED", "RINGING"), false);
  assert.equal(shouldApplyTelephonyCallStatus("CONNECTED", "CONNECTED"), true);
});

test("accepts terminal gateway statuses and never reopens a completed call", () => {
  assert.equal(shouldApplyTelephonyCallStatus("RINGING", "MISSED"), true);
  assert.equal(shouldApplyTelephonyCallStatus("CONNECTED", "ENDED"), true);
  assert.equal(shouldApplyTelephonyCallStatus("ENDED", "CONNECTED"), false);
});