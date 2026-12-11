# SM CITY Asset Studio — V1 development branch
Base: 9e076c0c73f801fa77a5118240042ffa10fe3cb1. Not merged or deployed.
- Studio is a separate page and does not import the game loop. Existing creator dashboard and save-copy functions remain under ข้อมูลผู้สร้าง.
- Menu saves to a unique local durable slot, then navigates; return attempts to restore that exact slot. Must browser-test failure handling and desktop EXE routing before release.
- Registry is extracted from the original game catalog and parking drawing/slot functions. Adapter calls original 3D renderer building method, not a replacement building. Preview uses basic material approximations; factory effects, exact nighttime shaders, texture materials and actual LOD equivalence not yet verified. Functional overlays show actual slot positions and visual lane rectangles, not complete traffic swept paths. Functional layer is locked. Full collision validation, all-building render parity, gizmo editing, and final game export are outstanding.
- AI accepts JSON only (no eval). Geometry IDs are tied to the source revision and captured original geometries. Import validates schema, basic values, and part centers; not full collision or performance certification.
- Draft API staged in supabase/functions/smgame-asset-studio/index.ts and SQL in supabase/studio-drafts.sql. Not deployed. Existing game account is custom session based; verify creator access endpoint with actual auth before deploying. Gateway must be configured for this custom bearer token only if the function's server-side creator check is verified. Do not expose service role keys. No direct browser DB writes. Review server validation/rate limits and retention before deployment.
- Production uses original GitHub models; draft export is JSON only, no auto-commit. Do not merge until tests pass and owner approves release. No model replacement authorized.

## Review 2026-12-11
- Headless test with vendored Three.js core and canvas stub captured all 47 catalog types, validated all 47 original models, and rejected 9 malformed model cases. Not a WebGL/browser test.
- Shared schema is version-pinned, whitelists exact catalog keys and geometry IDs, and bounds part counts. Draft API reuses the existing server-side creator check; live function source verified custom hashed sessions, expiry, account disabled status and developer role. Only this new function should be deployed with verify_jwt=false after staging verification; no production DB changes performed.
- Draft save now debounced 5s, serialized, retry-idempotent; newest compatible revision loaded on opening an asset. Explicit warning on switching after a failed save. Database retention, rate limits and concurrent multi-device editing still require a release decision.
- Studio return uses a dedicated preserve-time loader option; normal load behavior unchanged. Browser and EXE save/return regression tests still required, including active vehicles and failed save/restore.
- Collision/road-swept-path analysis, exact material and animation parity, drag gizmos, FPS stress testing, and GitHub final export remain unimplemented. Not production-ready. Do not merge before release review.

- Origin check mirrors deployed creator endpoint (GitHub Pages or localhost only) and forwards the validated origin for the server-to-server access check. Native file:// wrapper support is not verified. Do not disable creator authorization. Draft handler separated for mock tests. Concurrent asset switching guarded.

## AI-first editor
AI Patch supports exact IDs, guarded property matches, add/update/remove, and stale-draft fingerprint checks. Compact group/selected/all context modes. Imported model or patch is staged in an unsaved visual preview with a diff; Apply changes only the draft and creates one undo step. Full JSON remains supported. Manual controls remain available. No code execution. Unit tests cover atomicity and 11 invalid cases. Browser interaction and full traffic collision validation still outstanding.

- Auth compatibility hotfix: recognize both existing game session storage and legacy Supabase Auth storage; server creator check remains mandatory. No tokens in URLs. Direct entry returns to game without requiring a recovery save. The new draft handler accepts either token format only for delegation to the existing verified creator endpoint (not yet deployed).
