-- Errors the browser reports (POST /client-errors). Container logs are lost on every deploy,
-- so these live here. Rows older than 14 days are deleted on the next insert.
create table client_errors (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  kind text not null,
  message text not null,
  stack text,
  path text not null,
  request_id text,
  status integer,
  code text,
  release text,
  user_agent text
);
create index client_errors_created_at on client_errors (created_at);
