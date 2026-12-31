-- V23: existing Scope Sweeper objects are untouched.
alter table public.combative_sticks_mod_leaderboard add column ghost_path text;
alter table public.combative_sticks_shift_leaderboard add column ghost_path text;
create unique index cs_mod_name_difficulty on public.combative_sticks_mod_leaderboard (lower(btrim(player_name)), difficulty);
create unique index cs_shift_name_difficulty on public.combative_sticks_shift_leaderboard (lower(btrim(player_name)), difficulty);
grant select (id) on public.combative_sticks_mod_leaderboard to anon, authenticated;
grant select (id) on public.combative_sticks_shift_leaderboard to anon, authenticated;
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('combative-sticks-ghosts','combative-sticks-ghosts',false,8388608,array['application/gzip','application/x-gzip'])
on conflict (id) do nothing;
-- Only the trusted Edge Function calls this atomic best-snapshot replacement.
create or replace function public.cs_publish_snapshot(p_mode text, p_row jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  tbl text; oldrow jsonb; oldpath text; rid uuid; nm text; diff text; claimant uuid; payload jsonb; fields text; values_sql text;
begin
  if p_mode='mouse' then tbl:='combative_sticks_mod_leaderboard';
  elsif p_mode='type' then tbl:='combative_sticks_shift_leaderboard';
  else raise exception 'invalid mode'; end if;
  nm:=lower(btrim(p_row->>'player_name')); diff:=p_row->>'difficulty'; claimant:=(p_row->>'player_id')::uuid;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(tbl||':'||nm||':'||diff,0));
  execute format('select to_jsonb(t) from public.%I t where lower(btrim(player_name))=$1 and difficulty=$2',tbl) into oldrow using nm,diff;
  if oldrow is not null then
    if (oldrow->>'player_id')::uuid<>claimant then return jsonb_build_object('accepted',false,'reason','name_owned'); end if;
    if ((p_row->>'stages_completed')::int,(p_row->>'performance_score')::numeric,(p_row->>'accuracy')::numeric,-(p_row->>'active_ms')::bigint)
       <= ((oldrow->>'stages_completed')::int,(oldrow->>'performance_score')::numeric,(oldrow->>'accuracy')::numeric,-(oldrow->>'active_ms')::bigint) then
      return jsonb_build_object('accepted',false,'reason','personal_best_retained');
    end if;
    rid:=(oldrow->>'id')::uuid;oldpath:=oldrow->>'ghost_path';
    execute format('delete from public.%I where id=$1',tbl) using rid;
  else
    -- Existing unique(player_id,difficulty) protects one entry per identity.
    execute format('select to_jsonb(t) from public.%I t where player_id=$1 and difficulty=$2',tbl) into oldrow using claimant,diff;
    if oldrow is not null then return jsonb_build_object('accepted',false,'reason','identity_already_named'); end if;
    rid:=gen_random_uuid();
  end if;
  payload:=p_row||jsonb_build_object('id',rid,'updated_at',clock_timestamp());
  execute format('insert into public.%I select (jsonb_populate_record(null::public.%I,$1)).*',tbl,tbl) using payload;
  return jsonb_build_object('accepted',true,'id',rid,'old_path',oldpath);
end $$;
revoke all on function public.cs_publish_snapshot(text,jsonb) from public, anon, authenticated;
grant execute on function public.cs_publish_snapshot(text,jsonb) to service_role;
