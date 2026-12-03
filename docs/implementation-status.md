# Personal-workspace implementation status

The original comparison cataloged 624 Notion checks across 63 groups. That was a baseline inventory of the original repository, not a claim that every item could be implemented by adding a control. This branch concentrates on the personal web workspace requested afterward. Billing, Marketplace distribution, enterprise administration and separate native applications are excluded.

| Area | Implemented in this branch | Boundaries / remaining work |
| --- | --- | --- |
| Pages and connections | Canonical database item page IDs; page/row title synchronization; nested navigation, mentions, backlinks, synced blocks, linked database sources | No full knowledge graph or recursive subpage duplication; metadata refresh is not collaborative editing |
| Access | Consistent read/edit/manage checks across routes; parent inheritance, explicit grants API, public reads; locking, protected uploads | Fine-grained grant administration currently API-only; no row-policy rule builder or enterprise roles |
| Recovery | Soft Trash with subtree restore, archive, atomic batch editing, revisions, draft download/retry, undo/redo; stable block history restoration | History covers page title/icon/blocks, not database schema/cell history. No CRDT/realtime multi-cursor editing or offline-first workspace |
| Editor | Rich text, heading/checklist/list, quote/callout, equations, nested toggle/columns, tables, code, images/files/media, bookmarks, TOC, synced content | No live link-preview crawler, arbitrary embed integration catalog, synced-block permissions editor, full Notion keyboard/mobile parity or annotation selection UI |
| Database engine | Typed validation, protected title identity, relation inverse/cardinality, permission-filtered rollups, safe formula parser/cycle diagnostics | Formula subset, not all 88 cataloged Notion functions or Formula 2.0 list/lambda semantics; no automation rules, recurring templates or external SQL/data connectors |
| Database views | Independent persistent view instances, source links, typed nested filters, multi-sort, query cursor, templates, personal authenticated forms | Query/computation currently loads accessible source rows in memory, appropriate for personal scale; no indexed large-workspace query engine or public anonymous forms |
| Layouts | Table, board, calendar, list, gallery, timeline, chart, map, feed and dashboard | Charts/maps/dashboards are local layouts, not full Notion BI/dashboard parity; no geocoding, calendar recurrence rules, dependency scheduling or provider-backed map tiles |
| Comments/search | Replies, edit/delete placeholders, resolve/reopen, reactions; recursive content search and permission-filtered backlinks | No delivered email/push notifications, reminder scheduler, selection-based inline comment creation, advanced search UI or full-text index |
| Import/export | Portable ZIP roundtrip with ID remapping, sources/views/forms/templates/relations/assets; Markdown/CSV ZIP migration with notices | Notion's lossy export cannot restore unavailable native metadata; no DOCX/PDF/HTML conversion or one-click live Notion workspace migration |
| Google Calendar | OAuth PKCE; encrypted tokens; read selected calendars/events; explicit publish/update dated rows into app-created calendar | Mock tests only until owner configures Google OAuth. No automatic/two-way sync, webhook subscriptions, deletion propagation or native Calendar dependency |
| Optional AI | Existing page-context actions now enforce page access and return a setup error without credentials | Existing external Anthropic integration, not Notion AI search/agents, meeting transcription or model training |
| Self-hosting | Node22, lockfiles/CI, same-origin proxies, strong bootstrap credentials, password change/session invalidation, disabled-by-default remote backup | No managed cloud service, comprehensive load/mobile/accessibility certification or production penetration test |

## Validation evidence

Automated tests run against temporary synthetic data and mock Google OAuth/API clients. Browser smoke checks exercise the actual app against a separate fixture, never the owner's existing data. Build success verifies compilation, not complete feature parity. No real Google account/calendar mutation is performed as part of development.

Before normal use: back up the current volume, set new secrets, configure HTTPS if exposed remotely, and complete a live Google OAuth/publish test with the intended account. Keep exported ZIPs private because they contain workspace content.
