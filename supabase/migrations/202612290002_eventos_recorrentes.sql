-- Adiciona recorrência aos acontecimentos sem alterar os registros existentes.
alter table public.amor_eventos
  add column if not exists repeticao text not null default 'nenhuma'
  check (repeticao in ('nenhuma','mensal','anual'));

-- Compatibilidade: aniversários existentes passam a repetir anualmente;
-- datas especiais existentes passam a repetir mensalmente.
update public.amor_eventos
set repeticao = case
  when categoria = 'aniversario' then 'anual'
  when categoria = 'especial' then 'mensal'
  else 'nenhuma'
end
where repeticao = 'nenhuma';