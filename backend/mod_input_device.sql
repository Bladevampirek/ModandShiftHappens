-- Backward-compatible MOD-only input classification, V56.
-- Keep all existing public scores, rank rules, ghost IDs and policies.
-- Existing scores and old-client uploads have no reliable input-device field.
alter table public.combative_sticks_mod_leaderboard
  add column input_device text
    check (input_device in ('mouse','lightgun'));
comment on column public.combative_sticks_mod_leaderboard.input_device is
  'Self-reported MOD input from the Lightgun checkbox: lightgun, mouse or NULL (not recorded).';
grant select (input_device) on public.combative_sticks_mod_leaderboard to anon, authenticated;
notify pgrst, 'reload schema';
