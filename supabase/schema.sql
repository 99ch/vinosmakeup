-- ==========================================================================
-- VINO'S MAKEUP — rendez-vous et créneaux bloqués (Supabase / Postgres)
--
-- Mise en place :
--   1. Créer un projet sur https://supabase.com (région la plus proche : eu-west).
--   2. SQL Editor > coller ce fichier > Run.
--   3. Authentication > Users > Add user : créer le compte admin (e-mail + mot de passe).
--   4. Ajouter son e-mail dans la table admins (dernière ligne de ce fichier).
--   5. Authentication > Sign In / Providers : désactiver « Allow new users to sign up ».
--   6. Project Settings > API : copier l'URL du projet et la clé publique
--      (anon / publishable) dans scripts/supabase-config.js.
--   7. Alerte e-mail : créer la clé Resend et l'enregistrer (fin de ce fichier).
--
-- Le fichier peut être relancé sans risque : il ne supprime aucune donnée.
-- ==========================================================================

-- --- Admins : seuls ces e-mails voient et gèrent les rendez-vous ---
create table if not exists public.admins (
  email text primary key
);
alter table public.admins enable row level security;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admins
    where lower(email) = lower(auth.jwt() ->> 'email')
  );
$$;

-- --- Créneaux bloqués : time vide = journée entière ---
create table if not exists public.blocked_slots (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  day date not null,
  time time,
  reason text check (char_length(reason) <= 200)
);
create index if not exists blocked_slots_day_idx on public.blocked_slots (day);
alter table public.blocked_slots enable row level security;

drop policy if exists "blocked_slots lecture publique" on public.blocked_slots;
create policy "blocked_slots lecture publique" on public.blocked_slots
  for select to anon, authenticated using (true);

drop policy if exists "blocked_slots gestion admin" on public.blocked_slots;
create policy "blocked_slots gestion admin" on public.blocked_slots
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- --- Rendez-vous ---
create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  firstname text not null check (char_length(firstname) between 1 and 80),
  lastname text not null check (char_length(lastname) between 1 and 80),
  phone text not null check (char_length(phone) between 6 and 30),
  service text not null,
  day date not null,
  time time not null,
  message text check (char_length(message) <= 1000),
  status text not null default 'en_attente'
    check (status in ('en_attente', 'confirme', 'annule', 'termine')),
  source text not null default 'site' check (source in ('site', 'admin')),
  note text check (char_length(note) <= 1000)
);

-- Liste des soins (à garder alignée avec rendez-vous.html et scripts/admin.js).
alter table public.appointments drop constraint if exists appointments_service_check;
alter table public.appointments add constraint appointments_service_check check (service in (
    'Cils', 'Sourcils', 'Ongles', 'Épilation', 'Maquillage durable', 'Soins du corps',
    'Attache de foulard'
));

create index if not exists appointments_day_idx on public.appointments (day, time);
alter table public.appointments enable row level security;

-- Le public peut seulement déposer une demande en attente, à venir, hors créneau bloqué.
-- Il ne peut ni lire, ni modifier, ni supprimer.
drop policy if exists "appointments demande publique" on public.appointments;
create policy "appointments demande publique" on public.appointments
  for insert to anon, authenticated
  with check (
    status = 'en_attente'
    and source = 'site'
    and note is null
    and day >= current_date
    and day <= current_date + 180
    and not exists (
      select 1 from public.blocked_slots b
      where b.day = appointments.day
        and (b.time is null or b.time = appointments.time)
    )
  );

drop policy if exists "appointments gestion admin" on public.appointments;
create policy "appointments gestion admin" on public.appointments
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- --- Droits des rôles de l'API (les règles ci-dessus filtrent ensuite ligne par ligne) ---
grant usage on schema public to anon, authenticated;
grant select on public.blocked_slots to anon;
grant insert on public.appointments to anon;
grant select, insert, update, delete on public.blocked_slots, public.appointments to authenticated;
grant execute on function public.is_admin() to authenticated;

-- --- Alerte e-mail automatique au salon (Resend) ---
-- Chaque demande déposée sur le site envoie un e-mail au salon, sans action de la cliente.
-- La clé Resend reste dans le schéma « private », qui n'est pas exposé par l'API du site.
create extension if not exists pg_net;
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- Ancienne alerte WhatsApp (CallMeBot), remplacée par l'e-mail
drop trigger if exists appointments_whatsapp_alert on public.appointments;
drop table if exists private.whatsapp_alert;

create table if not exists private.email_alert (
  id boolean primary key default true check (id), -- une seule ligne
  apikey text not null,     -- clé Resend (re_…)
  recipient text not null,  -- adresse qui reçoit les alertes
  sender text not null default 'VINO''S MAKEUP <onboarding@resend.dev>',
  admin_url text not null default 'https://www.vinosmakeup.com/admin.html'
);
alter table private.email_alert enable row level security; -- aucune règle : seul le propriétaire y accède

create or replace function private.html(value text)
returns text
language sql
immutable
as $$
  select replace(replace(replace(replace(coalesce(value, ''), '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '"', '&quot;');
$$;

create or replace function private.notify_new_appointment()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
declare
  cfg private.email_alert;
  days text[] := array['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  months text[] := array['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet',
                         'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  client text;
  who text;
  slot text;
  wa text;
  rows text;
  body text;
begin
  select * into cfg from private.email_alert limit 1;
  if cfg is null then
    return new;
  end if;

  -- Numéro de la cliente au format wa.me (même règle que la page admin)
  client := regexp_replace(new.phone, '\D', '', 'g');
  if client like '00%' then client := substr(client, 3); end if;
  if length(client) = 10 and client like '0%' then client := '229' || client; end if;
  if length(client) = 8 then client := '22901' || client; end if;

  who := new.firstname || ' ' || new.lastname;
  slot := days[extract(dow from new.day)::int + 1] || ' ' || extract(day from new.day)::int || ' '
    || months[extract(month from new.day)::int] || ' à ' || to_char(new.time, 'HH24:MI');
  wa := 'https://wa.me/' || client || '?text=' || replace(replace(
    'Bonjour ' || new.firstname || ', nous avons bien reçu votre demande de rendez-vous.',
    ' ', '%20'), ',', '%2C');

  rows := '<tr><td style="padding:6px 16px 6px 0;color:#7a6249">Cliente</td><td>' || html(who) || '</td></tr>'
    || '<tr><td style="padding:6px 16px 6px 0;color:#7a6249">Soin</td><td>' || html(new.service) || '</td></tr>'
    || '<tr><td style="padding:6px 16px 6px 0;color:#7a6249">Créneau</td><td>' || html(slot) || '</td></tr>'
    || '<tr><td style="padding:6px 16px 6px 0;color:#7a6249">Téléphone</td><td>' || html(new.phone) || '</td></tr>'
    || coalesce('<tr><td style="padding:6px 16px 6px 0;color:#7a6249;vertical-align:top">Message</td><td style="white-space:pre-wrap">'
      || html(new.message) || '</td></tr>', '');

  body := '<div style="font-family:Arial,sans-serif;font-size:15px;color:#2b2620;max-width:520px">'
    || '<h2 style="font-family:Georgia,serif;font-weight:normal;margin:0 0 16px">Nouvelle demande de rendez-vous</h2>'
    || '<table style="border-collapse:collapse;margin-bottom:24px">' || rows || '</table>'
    || '<a href="' || html(wa) || '" style="display:inline-block;padding:10px 18px;background:#25d366;color:#fff;text-decoration:none;margin-right:8px">Répondre sur WhatsApp</a>'
    || '<a href="' || html(cfg.admin_url) || '" style="display:inline-block;padding:10px 18px;background:#2b2620;color:#faf7f2;text-decoration:none">Gérer les rendez-vous</a>'
    || '</div>';

  -- Requête asynchrone : la demande est enregistrée même si Resend ne répond pas.
  begin
    perform net.http_post(
      url := 'https://api.resend.com/emails',
      headers := jsonb_build_object('Authorization', 'Bearer ' || cfg.apikey, 'Content-Type', 'application/json'),
      body := jsonb_build_object(
        'from', cfg.sender,
        'to', jsonb_build_array(cfg.recipient),
        'subject', 'Nouvelle demande : ' || who || ' · ' || new.service || ' · ' || slot,
        'html', body,
        'text', 'Nouvelle demande de rendez-vous' || chr(10) || chr(10)
          || who || chr(10) || new.service || ' · ' || slot || chr(10) || 'Tél. : ' || new.phone
          || coalesce(chr(10) || 'Message : ' || new.message, '') || chr(10) || chr(10)
          || 'Répondre : ' || wa || chr(10) || 'Gérer : ' || cfg.admin_url
      )
    );
  exception when others then
    raise warning 'Alerte e-mail non envoyée : %', sqlerrm;
  end;
  return new;
end;
$$;

drop trigger if exists appointments_email_alert on public.appointments;
create trigger appointments_email_alert
  after insert on public.appointments
  for each row
  when (new.source = 'site')
  execute function private.notify_new_appointment();

-- --- À compléter puis exécuter (ne pas commiter les vraies valeurs) ---
-- Compte admin :
-- insert into public.admins (email) values ('makeupvinos@gmail.com') on conflict do nothing;
--
-- Alerte e-mail : créer un compte sur https://resend.com, puis API Keys > Create API Key
-- (permission « Sending access »). Sans domaine vérifié, Resend n'envoie qu'à l'adresse
-- du compte Resend : mettre cette adresse en destinataire.
-- insert into private.email_alert (apikey, recipient) values ('re_CLE_RESEND', 'adresse@exemple.com')
--   on conflict (id) do update set apikey = excluded.apikey, recipient = excluded.recipient;
