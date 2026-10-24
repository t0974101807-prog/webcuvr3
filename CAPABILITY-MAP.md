# Capability Map: Case Identity, Scan Linking, and Meetings

| Module id | Responsibility | Depends on |
|---|---|---|
| `case-identity` | Issue and display editable litigation case codes across Tranh tụng, QR, and finance; resolve links by both case code and system ID, preferring the system ID | — |
| `scan-linking` | Attach one scanned file to an optional litigation case after OCR and store the case code with OCR output | `case-identity`, existing document storage |
| `meetings` | Immediate and scheduled meetings for a case or company-wide, invited external partners, synchronized meeting/calendar listings, and readable contrast | `case-identity`, existing calendar and meeting provider |

Build order: `case-identity` → `scan-linking` and `meetings` (independent after the shared identity contract is stable). The current case-identity scope covers Tranh tụng, QR, and finance; calendar/event and meeting-facing identity links are deferred to the meetings/calendar phase. QR tokens and transaction IDs remain unchanged.

The approved meeting access scope is internal users and explicitly invited partners; a room link alone must not grant public access. Unresolved case IDs may be retained as notes but must not be presented as verified case links.
