-- A niche whose keywords or market change is measured again: its previous score described other
-- searches, so it is cleared at once (the screens say « à analyser ») and the market watch is due.
create function private.reset_niche_measures()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.keywords is distinct from old.keywords or new.market is distinct from old.market then
    new.ads_signal := null;
    new.trends_signal := null;
    new.trends_checked_at := null;
    new.score := null;
    new.score_reasons := '[]'::jsonb;
    new.missing_sources := array['ads', 'trends'];
    new.scored_at := null;
  end if;
  return new;
end;
$$;

revoke execute on function private.reset_niche_measures() from public;

create trigger niches_reset_measures
  before update of keywords, market on public.niches
  for each row execute function private.reset_niche_measures();
