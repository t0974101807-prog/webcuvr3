# IoT person tracking

## Current capability

The IoT module has an additive **Theo dõi người** view backed by
`GET /api/iot/person-tracks`. The endpoint lists the latest 100 unexpired
track snapshots and is limited to administrator, director, and controller roles.

Registered `esp32_cam`, `camera_tracker`, and `person_tracker` devices can post
events to `POST /api/iot/person-tracks` using their device API key in the
`x-api-key` header. The server accepts only a temporary tracker ID, event
type, normalized center coordinates, confidence, and observation time. It
rejects unknown fields, including employee identifiers, image URLs, and face
data. The tracking route never writes camera frames or biometric templates.

Example payload:

```json
{
  "device_id": "registered-camera-id",
  "track_id": "camera-session-7-track-12",
  "event_type": "moved",
  "confidence": 0.91,
  "center_x": 0.42,
  "center_y": 0.75,
  "observed_at": "2026-10-04T07:30:00.000Z"
}
```

`track_id` is a short-lived pseudonym, not an employee identity. Trackers
should rotate it when a camera tracking session restarts and must not encode a
name, staff code, or other stable identifier in it. Events expire 24 hours
after the latest observation. Repeated observations update one snapshot per
device/track rather than writing every camera frame to SQLite. Expired rows are
deleted on event ingestion/read and by the server's hourly maintenance task.
The returned zone is read from the registered device configuration, not
accepted from the camera payload.

This endpoint accepts tracking output; it does not itself decode a camera
stream or run an inference model. No tracker library or model has been added
to the Legal OS process. The camera/edge inference deployment still needs to
be selected, licensed, secured, and connected to this API. The references
provided for that evaluation are [Roboflow Trackers](https://github.com/roboflow/trackers),
[Ultralytics](https://github.com/ultralytics/ultralytics),
[person-detection-and-tracking projects](https://github.com/topics/person-detection-and-tracking),
and [ByteTrack-V2](https://github.com/ifzhang/ByteTrack-V2).

## Identity and face recognition boundary

This tracking flow does not identify employees. Employee linkage should use a
separate, authorized badge/QR or authenticated check-in flow. The person-track
endpoint rejects identity fields and does not invoke face matching. Any future
face-recognition integration requires
documented consent and withdrawal, approved camera zones, non-biometric
fallback, role-scoped enrollment/deletion, retention for any vendor/device
template, and audit coverage before it is connected.

## Deployment verification

Register each camera/tracker as an IoT device, keep its one-time API key in a
secret store, and test it on the HQ/VPN network. Confirm an authorized IoT
operator can view events, unauthenticated/unauthorized users cannot, expired
events are physically removed, and the edge tracker sends no frames, names,
face embeddings, or staff codes. This repository does not provision cameras,
VPN access, or an inference runtime.
