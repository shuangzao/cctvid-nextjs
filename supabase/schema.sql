-- CCTVID Next.js — skema Supabase (login GitHub, komentar, reaksi,
-- Tonton Nanti, riwayat). Jalankan sekali di Supabase Dashboard →
-- SQL Editor → New query → tempel seluruh file ini → Run.
-- Aman dijalankan ulang (idempoten).
--
-- camera_id adalah slug kamera dari data/cameras.json (mis.
-- 'kab-bandung-ciparay'), bukan foreign key: data kamera tetap statis
-- di repo, Supabase hanya menyimpan data per pengguna.

create extension if not exists pgcrypto;

-- ------------------------------------------------------------------
-- Tabel
-- ------------------------------------------------------------------

create table if not exists public.profiles (
    id           uuid primary key references auth.users (id) on delete cascade,
    username     text,
    display_name text,
    avatar_url   text,
    created_at   timestamptz not null default now(),
    updated_at   timestamptz not null default now()
);

create table if not exists public.comments (
    id         uuid primary key default gen_random_uuid(),
    camera_id  text not null check (char_length(camera_id) between 1 and 200),
    user_id    uuid not null references public.profiles (id) on delete cascade,
    body       text not null check (char_length(btrim(body)) between 1 and 2000),
    created_at timestamptz not null default now()
);
create index if not exists comments_camera_created_idx
    on public.comments (camera_id, created_at desc);

create table if not exists public.reactions (
    user_id    uuid not null references public.profiles (id) on delete cascade,
    camera_id  text not null check (char_length(camera_id) between 1 and 200),
    kind       text not null check (kind in ('like', 'dislike')),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    primary key (user_id, camera_id)
);
create index if not exists reactions_camera_idx
    on public.reactions (camera_id, kind);

create table if not exists public.saved_cameras (
    user_id    uuid not null references public.profiles (id) on delete cascade,
    camera_id  text not null check (char_length(camera_id) between 1 and 200),
    created_at timestamptz not null default now(),
    primary key (user_id, camera_id)
);

create table if not exists public.watch_history (
    user_id    uuid not null references public.profiles (id) on delete cascade,
    camera_id  text not null check (char_length(camera_id) between 1 and 200),
    watched_at timestamptz not null default now(),
    primary key (user_id, camera_id)
);
create index if not exists watch_history_user_watched_idx
    on public.watch_history (user_id, watched_at desc);

-- ------------------------------------------------------------------
-- updated_at otomatis
-- ------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
    new.updated_at = now();
    return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
    before update on public.profiles
    for each row execute function public.set_updated_at();

drop trigger if exists reactions_set_updated_at on public.reactions;
create trigger reactions_set_updated_at
    before update on public.reactions
    for each row execute function public.set_updated_at();

-- ------------------------------------------------------------------
-- Profil otomatis saat pengguna baru daftar (GitHub OAuth).
-- Metadata GitHub: user_name, full_name, avatar_url.
-- ------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
    insert into public.profiles (id, username, display_name, avatar_url)
    values (
        new.id,
        coalesce(new.raw_user_meta_data ->> 'user_name',
                 new.raw_user_meta_data ->> 'preferred_username'),
        coalesce(new.raw_user_meta_data ->> 'full_name',
                 new.raw_user_meta_data ->> 'name',
                 new.raw_user_meta_data ->> 'user_name'),
        new.raw_user_meta_data ->> 'avatar_url'
    )
    on conflict (id) do nothing;
    return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
    after insert on auth.users
    for each row execute function public.handle_new_user();

-- ------------------------------------------------------------------
-- Row Level Security
-- Baca publik: profiles, comments, reactions (termasuk tamu/anon).
-- Tulis: hanya pemilik (auth.uid() = user_id / id).
-- saved_cameras & watch_history privat: hanya pemilik yang bisa baca.
-- ------------------------------------------------------------------

alter table public.profiles      enable row level security;
alter table public.comments      enable row level security;
alter table public.reactions     enable row level security;
alter table public.saved_cameras enable row level security;
alter table public.watch_history enable row level security;

-- profiles
drop policy if exists "profiles: baca publik"   on public.profiles;
drop policy if exists "profiles: buat sendiri"  on public.profiles;
drop policy if exists "profiles: ubah sendiri"  on public.profiles;
create policy "profiles: baca publik"
    on public.profiles for select
    using (true);
create policy "profiles: buat sendiri"
    on public.profiles for insert to authenticated
    with check (auth.uid() = id);
create policy "profiles: ubah sendiri"
    on public.profiles for update to authenticated
    using (auth.uid() = id)
    with check (auth.uid() = id);

-- comments
drop policy if exists "comments: baca publik"   on public.comments;
drop policy if exists "comments: tulis sendiri" on public.comments;
drop policy if exists "comments: ubah sendiri"  on public.comments;
drop policy if exists "comments: hapus sendiri" on public.comments;
create policy "comments: baca publik"
    on public.comments for select
    using (true);
create policy "comments: tulis sendiri"
    on public.comments for insert to authenticated
    with check (auth.uid() = user_id);
create policy "comments: ubah sendiri"
    on public.comments for update to authenticated
    using (auth.uid() = user_id)
    with check (auth.uid() = user_id);
create policy "comments: hapus sendiri"
    on public.comments for delete to authenticated
    using (auth.uid() = user_id);

-- reactions
drop policy if exists "reactions: baca publik"   on public.reactions;
drop policy if exists "reactions: buat sendiri"  on public.reactions;
drop policy if exists "reactions: ubah sendiri"  on public.reactions;
drop policy if exists "reactions: hapus sendiri" on public.reactions;
create policy "reactions: baca publik"
    on public.reactions for select
    using (true);
create policy "reactions: buat sendiri"
    on public.reactions for insert to authenticated
    with check (auth.uid() = user_id);
create policy "reactions: ubah sendiri"
    on public.reactions for update to authenticated
    using (auth.uid() = user_id)
    with check (auth.uid() = user_id);
create policy "reactions: hapus sendiri"
    on public.reactions for delete to authenticated
    using (auth.uid() = user_id);

-- saved_cameras (privat)
drop policy if exists "saved_cameras: baca sendiri"  on public.saved_cameras;
drop policy if exists "saved_cameras: buat sendiri"  on public.saved_cameras;
drop policy if exists "saved_cameras: hapus sendiri" on public.saved_cameras;
create policy "saved_cameras: baca sendiri"
    on public.saved_cameras for select to authenticated
    using (auth.uid() = user_id);
create policy "saved_cameras: buat sendiri"
    on public.saved_cameras for insert to authenticated
    with check (auth.uid() = user_id);
create policy "saved_cameras: hapus sendiri"
    on public.saved_cameras for delete to authenticated
    using (auth.uid() = user_id);

-- watch_history (privat)
drop policy if exists "watch_history: baca sendiri"  on public.watch_history;
drop policy if exists "watch_history: buat sendiri"  on public.watch_history;
drop policy if exists "watch_history: ubah sendiri"  on public.watch_history;
drop policy if exists "watch_history: hapus sendiri" on public.watch_history;
create policy "watch_history: baca sendiri"
    on public.watch_history for select to authenticated
    using (auth.uid() = user_id);
create policy "watch_history: buat sendiri"
    on public.watch_history for insert to authenticated
    with check (auth.uid() = user_id);
create policy "watch_history: ubah sendiri"
    on public.watch_history for update to authenticated
    using (auth.uid() = user_id)
    with check (auth.uid() = user_id);
create policy "watch_history: hapus sendiri"
    on public.watch_history for delete to authenticated
    using (auth.uid() = user_id);

-- ------------------------------------------------------------------
-- Grant eksplisit (RLS di atas tetap yang membatasi baris).
-- ------------------------------------------------------------------

grant select on public.profiles, public.comments, public.reactions
    to anon, authenticated;
grant insert, update on public.profiles to authenticated;
grant insert, update, delete on public.comments, public.reactions
    to authenticated;
grant select, insert, delete on public.saved_cameras to authenticated;
grant select, insert, update, delete on public.watch_history to authenticated;

-- ------------------------------------------------------------------
-- Pastikan FK ke profiles benar-benar ada (tabel lama bisa saja
-- terbuat tanpa FK, lalu embed PostgREST comments→profiles gagal
-- PGRST200) dan segarkan schema cache PostgREST.
-- ------------------------------------------------------------------

do $$
begin
    if not exists (select 1 from pg_constraint where conname = 'comments_user_id_fkey') then
        alter table public.comments
            add constraint comments_user_id_fkey
            foreign key (user_id) references public.profiles (id) on delete cascade;
    end if;
    if not exists (select 1 from pg_constraint where conname = 'reactions_user_id_fkey') then
        alter table public.reactions
            add constraint reactions_user_id_fkey
            foreign key (user_id) references public.profiles (id) on delete cascade;
    end if;
    if not exists (select 1 from pg_constraint where conname = 'saved_cameras_user_id_fkey') then
        alter table public.saved_cameras
            add constraint saved_cameras_user_id_fkey
            foreign key (user_id) references public.profiles (id) on delete cascade;
    end if;
    if not exists (select 1 from pg_constraint where conname = 'watch_history_user_id_fkey') then
        alter table public.watch_history
            add constraint watch_history_user_id_fkey
            foreign key (user_id) references public.profiles (id) on delete cascade;
    end if;
end $$;

notify pgrst, 'reload schema';
