import assert from "node:assert/strict";
import { test } from "node:test";
import { Track as LiveKitTrack } from "livekit-client";
import { getVideoObjectFit, isCameraEnabled, selectVideoPublication } from "./LiveKitParticipantGrid";

test("shows a participant's screen share instead of their camera while sharing", () => {
  const camera = { source: LiveKitTrack.Source.Camera, id: "camera" };
  const screenShare = { source: LiveKitTrack.Source.ScreenShare, id: "screen-share" };

  assert.equal(selectVideoPublication([camera, screenShare])?.id, "screen-share");
});

test("shows the participant's camera when they are not sharing a screen", () => {
  const camera = { source: LiveKitTrack.Source.Camera, id: "camera" };

  assert.equal(selectVideoPublication([camera])?.id, "camera");
});

test("fits the entire shared screen in the participant tile", () => {
  assert.equal(getVideoObjectFit(LiveKitTrack.Source.ScreenShare), "object-contain");
});

test("fills the participant tile with camera video", () => {
  assert.equal(getVideoObjectFit(LiveKitTrack.Source.Camera), "object-cover");
});

test("does not report the camera as enabled when only screen sharing is published", () => {
  const screenShare = { source: LiveKitTrack.Source.ScreenShare, track: { id: "screen-share" } };

  assert.equal(isCameraEnabled([screenShare]), false);
});

test("reports the camera as enabled when its track is published", () => {
  const camera = { source: LiveKitTrack.Source.Camera, track: { id: "camera" } };
  const screenShare = { source: LiveKitTrack.Source.ScreenShare, track: { id: "screen-share" } };

  assert.equal(isCameraEnabled([camera, screenShare]), true);
});
