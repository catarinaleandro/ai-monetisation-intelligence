# D6 targeted staff audit cutover

Public aggregate reports remain public. Staff authenticate via Supabase email magic link with PKCE; the callback must be allowlisted. App sends JWT only server-side. Existing routing passphrase stays in place. Workflow browser scopes are derived from account UUID; historical anonymous records remain untouched and are not reassigned.

## Applied database prerequisites

```sql
begin;
create table dashboard_workflow.members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('viewer','reviewer','operator','auditor')),
  created_at timestamptz not null default now()
);
alter table dashboard_workflow.members enable row level security;
revoke all on dashboard_workflow.members from public, anon, authenticated, service_role;
-- Insert only a verified operator UUID via an administrator; do not store personal account IDs in Git.
commit;
begin;
create function dashboard_workflow.staff_actor()
returns uuid language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
 if actor is null or coalesce(auth.jwt()->>'is_anonymous','false') <> 'false' or not exists(
 select 1 from dashboard_workflow.members m join auth.users u on u.id=m.user_id
 join auth.sessions s on s.user_id=u.id
 where m.user_id=actor and m.role='operator' and u.email_confirmed_at is not null
 and s.id::text=auth.jwt()->>'session_id' and (s.not_after is null or s.not_after>now())
 ) then raise exception 'Staff access required' using errcode='42501'; end if;
 return actor;
end $$;
revoke all on function dashboard_workflow.staff_actor() from public,anon,authenticated,service_role;
grant usage on schema dashboard_workflow to authenticated;
grant execute on function dashboard_workflow.staff_actor() to authenticated;
create function public.ami_staff_actor() returns uuid language sql stable security invoker set search_path='' as $$select dashboard_workflow.staff_actor()$$;
revoke all on function public.ami_staff_actor() from public,anon,authenticated,service_role;
grant execute on function public.ami_staff_actor() to authenticated;
commit;
```

## Cutover
1. Deploy preview and check public reports and unauthenticated writes.
2. Deploy app and confirm staff magic link in same browser. Exact production callback configured.
3. Run staff-audit-d6.sql once after verifying staff sign-in. This denies every anonymous write to the three legacy audited workflow tables. Staff account, active session and workspace checked at DB.
4. Verify actual staff correction and D6 evidence; no historical attribution recovery.
5. Broader hardening (including n8n integrations, cached reports, provider recovery) remains in PR #2; reconcile pre-existing members table when merging later.
