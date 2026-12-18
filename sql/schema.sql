-- 1. aichat 테이블 생성
create table if not exists public.aichat (
    id text primary key,
    user_id text not null,
    question text not null,
    answer text not null,
    model text,
    created_at timestamptz default now()
);

-- 2. PostgREST 스키마 캐시 즉시 강제 새로고침 (PGRST205 해결)
notify pgrst, 'reload schema';
