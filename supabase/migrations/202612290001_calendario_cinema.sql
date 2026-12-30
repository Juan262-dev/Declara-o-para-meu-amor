-- Funcionalidades novas isoladas: calendário e cinema.
-- Dados e arquivos ficam públicos como o álbum atual; não armazenar conteúdo privado.
create table if not exists public.amor_eventos (
  id text primary key check (char_length(id) between 1 and 70),
  titulo text not null check (char_length(titulo) between 1 and 100),
  data date not null,
  descricao text not null default '' check (char_length(descricao) <= 600),
  categoria text not null default 'especial' check (categoria in ('aniversario','passeio','conquista','especial')),
  atualizado_em timestamptz not null default now()
);
create table if not exists public.amor_cinema (
  id text primary key check (char_length(id) between 1 and 70),
  titulo text not null check (char_length(titulo) between 1 and 100),
  descricao text not null default '' check (char_length(descricao) <= 500),
  tipo text not null check (tipo in ('link','upload')),
  url text not null check (char_length(url) between 1 and 1200),
  atualizado_em timestamptz not null default now()
);
alter table public.amor_eventos enable row level security;
alter table public.amor_cinema enable row level security;
revoke all on public.amor_eventos from public, anon, authenticated;
revoke all on public.amor_cinema from public, anon, authenticated;
grant all on public.amor_eventos to service_role;
grant all on public.amor_cinema to service_role;

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('amor-cinema-publico','amor-cinema-publico',true,26214400,array['video/mp4','video/webm'])
on conflict (id) do nothing;
