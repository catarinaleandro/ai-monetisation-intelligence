-- Read-only. Run against staging/production before preparing the source baseline.
-- Export the results and compare them with an administrator-only schema dump.
begin read only;
select n.nspname as schema_name,c.relname,c.relkind,c.relrowsecurity,c.relforcerowsecurity,
       c.reloptions,pg_get_userbyid(c.relowner) as owner,
       has_schema_privilege('anon',n.oid,'USAGE') as anon_schema_usage,
       has_schema_privilege('authenticated',n.oid,'USAGE') as authenticated_schema_usage,
       has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE') as anon_granted,
       has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE') as authenticated_granted
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname in ('raw','analytics','dashboard_workflow','public') and c.relkind in ('r','p','v','m')
order by 1,2;

select table_schema,table_name,column_name,data_type,is_nullable,column_default
from information_schema.columns
where table_schema in ('raw','analytics','dashboard_workflow')
order by table_schema,table_name,ordinal_position;

select n.nspname,c.relname,con.conname,con.convalidated,pg_get_constraintdef(con.oid) as definition
from pg_constraint con join pg_class c on c.oid=con.conrelid join pg_namespace n on n.oid=c.relnamespace
where n.nspname in ('raw','analytics','dashboard_workflow') order by 1,2,3;
select * from pg_policies where schemaname in ('raw','analytics','dashboard_workflow','public') order by 1,2,3;
select schemaname,tablename,indexname,indexdef from pg_indexes where schemaname in ('raw','analytics','dashboard_workflow') order by 1,2,3;
select n.nspname,p.proname,pg_get_function_identity_arguments(p.oid) as args,p.prosecdef,
       has_function_privilege('anon',p.oid,'EXECUTE') as anon_execute,
       has_function_privilege('authenticated',p.oid,'EXECUTE') as authenticated_execute
from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','dashboard_workflow')
order by 1,2,3;
rollback;
