-- schema.sql

begin;

create table if not exists public.aichat(
    id uuid primary key  default gen_random_uuid(),
    user_id text,
    question text,
    answer text,
    model text,
    created_at timestamptz default now()
);

do $$
begin
    if to_regclass('public.board') is null then
        create table public.board (
            id text primary key,
            title text not null,
            content text not null
        );
        alter table public.board enable row level security;
        grant select, insert, update, delete on public.board to service_role;
    end if;

    if to_regclass('public.item') is null then
        create table public.item (
            id text primary key,
            name text not null,
            price bigint not null check (price > 0),
            rate double precision not null check (rate > 0)
        );
        alter table public.item enable row level security;
        grant select, insert, update, delete on public.item to service_role;
    end if;
end;
$$;

alter table public.item
    add column if not exists category text,
    add column if not exists description text,
    add column if not exists image_url text;

alter table public.item
    add column if not exists member_price bigint check (member_price > 0);

commit;
