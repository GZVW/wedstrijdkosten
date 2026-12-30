-- Wedstrijdkosten GZVW
-- Plak dit hele bestand in Supabase > SQL Editor en klik op Run.
-- Gebruik hetzelfde project als de clubrecords. De tabel met records wordt niet aangepast.
-- Je kunt dit bestand veilig nog een keer uitvoeren; ingevoerde gegevens blijven staan.

begin;

do $$ begin
  if to_regprocedure('public.is_admin()') is null then
    raise exception 'De functie is_admin() ontbreekt. Voer dit uit in het Supabase-project van de clubrecords.';
  end if;
end $$;

-- 1. Tabellen
create table if not exists public.wk_personen (
  id bigint generated always as identity primary key,
  naam text not null check (length(trim(naam)) > 0),
  email text check (email = lower(trim(email)) and email like '%_@_%'),
  aangemaakt timestamptz not null default now()
);
create index if not exists wk_personen_email on public.wk_personen (email);

create table if not exists public.wk_wedstrijden (
  id bigint generated always as identity primary key,
  naam text not null check (length(trim(naam)) > 0),
  datum date not null,
  plaats text,
  aangemaakt timestamptz not null default now()
);

create table if not exists public.wk_kosten (
  id bigint generated always as identity primary key,
  persoon_id bigint not null references public.wk_personen(id) on delete cascade,
  wedstrijd_id bigint not null references public.wk_wedstrijden(id) on delete cascade,
  bedrag numeric(8,2) not null check (bedrag >= 0),
  opmerking text,
  unique (persoon_id, wedstrijd_id)
);
create index if not exists wk_kosten_wedstrijd on public.wk_kosten (wedstrijd_id);

-- 2. Welke personen horen bij het ingelogde, bevestigde mailadres?
create or replace function public.wk_mijn_personen()
returns setof bigint language sql stable security definer set search_path = '' as $$
  select p.id from public.wk_personen p
  join auth.users u on lower(u.email) = p.email
  where u.id = auth.uid() and u.email_confirmed_at is not null
$$;

-- 3. Voor beheerders: welke gekoppelde mailadressen hebben al een bevestigd account?
create or replace function public.wk_accounts()
returns setof text language sql stable security definer set search_path = '' as $$
  select distinct p.email from public.wk_personen p
  join auth.users u on lower(u.email) = p.email
  where u.email_confirmed_at is not null and public.is_admin()
$$;

revoke all on function public.wk_mijn_personen(), public.wk_accounts() from public, anon;
grant execute on function public.wk_mijn_personen(), public.wk_accounts() to authenticated;

-- 4. Toegang: beheerders alles, leden alleen hun eigen gegevens, en alleen om te lezen
alter table public.wk_personen    enable row level security;
alter table public.wk_wedstrijden enable row level security;
alter table public.wk_kosten      enable row level security;

revoke all on public.wk_personen, public.wk_wedstrijden, public.wk_kosten from anon, authenticated;
grant select, insert, update, delete on public.wk_personen, public.wk_wedstrijden, public.wk_kosten to authenticated;

drop policy if exists beheer on public.wk_personen;
drop policy if exists beheer on public.wk_wedstrijden;
drop policy if exists beheer on public.wk_kosten;
drop policy if exists eigen on public.wk_personen;
drop policy if exists eigen on public.wk_wedstrijden;
drop policy if exists eigen on public.wk_kosten;

create policy beheer on public.wk_personen    for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy beheer on public.wk_wedstrijden for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy beheer on public.wk_kosten      for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create policy eigen on public.wk_personen for select to authenticated
  using (id in (select public.wk_mijn_personen()));
create policy eigen on public.wk_kosten for select to authenticated
  using (persoon_id in (select public.wk_mijn_personen()));
create policy eigen on public.wk_wedstrijden for select to authenticated
  using (id in (select k.wedstrijd_id from public.wk_kosten k
                where k.persoon_id in (select public.wk_mijn_personen())));

-- 5. Alleen een mailadres dat een beheerder heeft gekoppeld, kan een nieuw account krijgen.
--    Dit houdt ook de clubrecords afgesloten nu leden zelf een account kunnen aanmaken.
create or replace function public.wk_controleer_nieuw_account()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.wk_personen p where p.email = lower(new.email)) then
    raise exception 'Dit mailadres is niet gekoppeld door een beheerder';
  end if;
  return new;
end $$;
revoke all on function public.wk_controleer_nieuw_account() from public, anon, authenticated;

drop trigger if exists wk_nieuw_account on auth.users;
create trigger wk_nieuw_account before insert on auth.users
  for each row execute function public.wk_controleer_nieuw_account();

commit;
