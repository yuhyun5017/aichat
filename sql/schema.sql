--schema.sql

create table if not exists public.aichat(
    id uuid primary key  default gen_random_uuid(),
    user_id text, 
    question text,
    answer text,
    model text,
    created_at timestamptz default now()
);

create table if not exists public.board (
    id text primary key,
    title text not null check (char_length(title) > 0),
    content text not null check (char_length(content) > 0)
);

create table if not exists public.item (
    id text primary key,
    name text not null check (char_length(name) > 0),
    price bigint not null check (price > 0),
    rate double precision not null check (rate > 0)
);
