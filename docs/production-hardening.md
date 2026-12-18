# Follow-up — public demo decision (15 Dec 2026)

The owner selected public synthetic aggregate reports with separately secured privileged operations. The staged code now implements that distinction; it is not deployed. Public AI-provider calls also require sign-in in the staged release to limit misuse and cost. No live authentication accounts exist yet. The existing demo remains accessible until coordinated rollout. Do not merge or execute the staged full migration until accounts, independent secrets, Cron and acceptance tests are ready.

Additional live changes were applied and verified in the SQL Editor: a unique assessment owner digest, idempotent exact retry, rejection of conflicting retries, routing plan/segment validation, and audit triggers on action receipts. See [supabase/live-safe-followup.sql](../supabase/live-safe-followup.sql). Existing data was not altered. Rollback-only tests for exact retry, conflicting retry and unknown routing plan passed. Verified zero unprotected tables and zero test rows left behind. The audit records legacy actors only when available; authenticated identity and recovery from uncertain provider writes still require the staged rollout.

# Live-safe update — 15 Dec 2026

A limited, non-breaking subset is now deployed to the live database after inspection through the SQL Editor. Full authentication/RPC cutover is still staged and must not be merged yet. The exact applied SQL is recorded in [supabase/live-safe-hardening.sql](../supabase/live-safe-hardening.sql); do not reapply it blindly.

- Enabled RLS on all six raw tables and analytics.dataset_metadata: 15 existing tables protected, zero unprotected in the audited schemas before adding a new RLS-protected audit table.
- Dashboard v2 and conversion result hashes matched before and after the RLS change; no reporting rows edited.
- Validated four new date and workflow consistency constraints: monthly usage first day, subscriptions valid interval, routing month first day, proposal status/reviewer/timestamp consistency. Existing data passed validation.
- Revoked anon/authenticated/PUBLIC execute on the obsolete overview and dashboard v1 RPCs. Five anonymous RPCs remain intentionally available for the currently deployed app: records, conversion, dashboard v2, session3 action and workflow. These are not yet remediated by the coordinated cutover.
- Added private legacy_change_audit table and triggers for proposal and routing writes. All grant and trigger checks passed; a proposal update was exercised in a rollback-only subtransaction and its audit row was verified then rolled back. The historical reviewer string is not authenticated; authenticated_actor is null for anonymous legacy calls. Prior history is not reconstructed.
- Source primary/foreign keys and count/price constraints were inspected live and found present. The actual schema dump still needs to be version-controlled. Avoid redundant constraints in the staged integrity migration when adapting it to live schema.
- At cutover, preserve the legacy audit table and proposal audit trigger; review disabling the redundant legacy routing trigger only after the new authenticated routing audit passes staging tests.
- The n8n visitor/assessment functions DO exist in the live database even though their code was not on main. Coordinate replacement of these integrations before revoking service-role grants in the full migration.

# Production hardening — staged rollout (not deployed)

This change preserves anonymous access to cached synthetic aggregate reports while requiring an invited account and role for private records, approvals, AI-provider calls, routing writes and external actions. It must be rolled out with the matching SQL, auth configuration and environment
variables. Do not merge into an auto-deploying branch before staging acceptance.

## Source schema and rollout blockers

The actual hosted database was not reachable from the review environment. The original source
DDL is not committed. Do not create a guessed baseline or overwrite historical data.

1. Restore connectivity to the AI Monetisation Intelligence project and create an isolated staging
   database with a verified schema/data copy. Export schema only using an administrator connection:
   `pg_dump --schema-only --no-owner --schema=raw --schema=analytics <staging-connection>`.
   Keep credentials out of commands, logs, source control and screenshots. Review grants, RLS,
   views, triggers, indexes and constraints; commit the reviewed baseline before a production release.
2. Run `supabase/source-schema-preflight.sql` (read-only) and check all existing raw/analytics
   consumers. Run `supabase/source-integrity.sql` in staging. It fails on conflicting or invalid rows;
   reconcile and quarantine upstream issues rather than editing observations silently. It enforces
   identifiers, foreign keys, domains, private raw access and indexes for the synthetic AI dataset.
   Do not use this script on the separate retail ingestion project.
3. The CLI was not installed in the review environment. The two upgrade scripts are deliberately
   outside the automatic migrations folder. With the Supabase CLI installed, use
   `supabase migration new source_integrity` and `supabase migration new production_hardening`;
   copy the respective reviewed scripts into the generated migration files. Apply once in staging,
   not directly against production. If the original schema differs, revise the constraints and tests.
4. Apply the source-integrity and production-hardening migrations; validate that the private
   `dashboard_workflow`, `raw` and `analytics` schemas are **not** exposed in Data API settings.
   Confirm legacy RPCs have no anonymous or authenticated grants. Only the new aggregate report RPC is callable anonymously. The migration initializes a
   report snapshot; schedule `select dashboard_workflow.refresh_reports();` every five minutes
   via Supabase Cron as the database owner, and alert on errors. Requests refuse snapshots older
   than 30 minutes. The new read RPCs never recompute the full dashboard on request.
5. In Supabase Auth, disable public signup, invite only approved users, enforce strong passwords,
   configure rate limits for password sign-in (including the trusted reverse proxy), and set a short
   JWT lifetime (at most one hour). Grant application membership as a DB administrator:
   `insert into dashboard_workflow.members(user_id,role) values ('<actual auth user UUID>','operator');`
   Roles: viewer = aggregate reports; reviewer = reports and own approvals; auditor = reports and
   synthetic account detail; operator = all those operations plus routing and outbound actions.
   These are application roles, not Supabase service-role keys. Reviewers cannot impersonate another
   user: the database derives identity and workspace from the authenticated JWT and checks current
   membership and session existence. Existing browser-scoped decisions remain historical and are
   **not** migrated to an authenticated identity.
6. Generate two independent random 32-byte hex secrets and their SHA-256 hex digests **privately**.
   Set server-only Vercel variables `WORKFLOW_WRITE_KEY` and `ACTION_WRITE_KEY`; insert their
   digests into `dashboard_workflow.operation_keys` with purposes `workflow` and `actions`.
   The clear keys are never stored in SQL. Remove the old `DASHBOARD_WORKFLOW_KEY` from deployments
   after cutover. Never set a service-role or integration key as NEXT_PUBLIC. No service-role is
   required by the main app. Keep existing provider passphrase checks; set edge body limits and
   rate limits on login/proxy routes. A session expires without automatic refresh; sign in again.
7. Deploy matching application code to an isolated preview that does not point to production.
   Test with each role and with no cookie. Verify real token issuance, logout/session revocation,
   permission denied, scope isolation, request quotas, source integrity, snapshots and provider
   failure handling. Run Supabase security/performance advisors, PostgreSQL tests and the production
   build. Do not deploy until these tests pass. Schedule a maintenance window for the SQL/app
   cutover; the old app intentionally stops working once legacy RPC grants are revoked; the replacement public reporting UI must be verified before cutover.

## Failure recovery

The external receipt stores pending/completed/failed/uncertain status, authenticated creator,
attempt count, timestamps and an append-only transition record. Definitively rejected writes
can be retried after review. A timeout or unconfirmed provider response is never automatically
retried: the identical reviewed request searches the configured provider for the exact full marker
and repairs the receipt if exactly one valid match has appeared. Pending records age to uncertain
after 60 seconds. No-match or multiple-match results remain uncertain. For moved Trello cards,
delayed GitHub search indexing or inaccessible results, an operator must reconcile in the provider
and a database administrator must verify/record the outcome. Do not reset unknown reservations
without documented proof that the provider did not create the item. Legacy receipts have no
verified owner; keep them and reconcile manually. Routing changes are audited with old/new
values, authenticated actor and timestamp, in the same transaction.

## Optional legacy n8n integrations

The welcome/visitor-log and assessment-save patches were not in the audited main branch.
The hardening script revokes their legacy public RPC grants **if those functions exist**, including
service-role execution, and removes direct access to the private workflow tables. It does not
delete records. They are intentionally quarantined until replaced: never apply those old patches
or import those old workflow exports in production. Revoke/rotate the former
`VISITOR_LOG_SUPABASE_SECRET` in Vercel and n8n after confirming all consumers. A future integration
must use the authenticated application's server route for persistence and a credential limited to
the n8n webhook; n8n must not hold a Supabase service-role secret. Visitor and assessment features
are not part of the committed dashboard and are not included in this release.

## Acceptance checklist

- [ ] Reviewed actual schema-only dump and live grants; all tables, views and functions inspected.
- [ ] Source constraint migration succeeds with reconciled existing data.
- [ ] Anonymous synthetic aggregate report succeeds; anonymous record, approval and action execution fails.
- [ ] Valid viewer can read report but cannot explore account details or write.
- [ ] Non-member and revoked session are denied; spoofed reviewer name is ignored.
- [ ] Two users see only their own proposal records; demo and live remain separate.
- [ ] Independent workflow and action secrets; wrong key or viewer role denied.
- [ ] 15/min individual-record and 30/min workflow/action quotas enforced; at most four
  record queries run concurrently; test peak load and DB plans.
- [ ] Two concurrent routing updates: only one expected-version save succeeds; audit row has actor.
- [ ] Two identical outbound submissions create at most one reservation; definitive rejection
  may retry, uncertain result cannot repost; positive exact marker repairs the receipt.
- [ ] Cron refresh works; expired snapshot rejects requests; restore backup rehearsed.
- [ ] SQL regression tests, application build, and actual provider integration tests pass.

## Validation performed in this workspace

- Four Node tests of exact-marker reconciliation passed.
- Changed JS/TS/TSX files transpiled with esbuild (syntax only).
- Production build unavailable: offline dependency installation lacks @fontsource/barlow.
- Live schema and SQL execution unavailable: Supabase connection terminated on timeout; local
  Postgres initialization failed because the sandbox denies shared memory. Tests in
  `supabase/tests/production-hardening-test.sql` are staging checks, not executed results.
