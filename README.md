# App do Meu Amor ❤️

Um álbum digital para guardar histórias, fotos, mensagens e planos. O projeto é feito com HTML, CSS e JavaScript, com integração opcional ao Supabase para sincronizar os dados entre aparelhos.

> **Atenção à privacidade:** o aplicativo e seus dados publicados são públicos. Não há login nem área privada. Qualquer pessoa que tenha o endereço do app pode visualizar o conteúdo e, pelas funções públicas disponíveis, também pode alterar registros. Não envie informações, fotos ou vídeos que devam permanecer privados.

## Funcionalidades

### Memórias e história
- Livro digital com capítulos, navegação entre páginas e galeria de fotos ampliáveis.
- Cartinha com declaração, cronômetro do relacionamento e comemoração mensal.
- Editor para atualizar fotos, legendas, datas e relatos.
- Pote de bilhetinhos e música por link externo.
- Lista de sonhos e planos, com acompanhamento dos itens.
- Cartinhas programadas para uma data única ou repetição anual.
- Temas visuais: rosa, vermelho, lilás e escuro.

### Calendário do Amor
- Calendário mensal com navegação entre meses.
- Cadastro, edição e remoção de acontecimentos.
- Categorias: aniversário, passeio, conquista e especial.
- Recorrência: não repetir, todo mês ou todo ano.
- Sugestão automática de repetição mensal para acontecimentos especiais e anual para aniversários.
- Eventos mensais ou anuais aparecem nos meses correspondentes. Quando o mês não tem o dia escolhido (por exemplo, dia 31 em fevereiro), a ocorrência é exibida no último dia do mês.
- **Observação:** editar ou excluir um evento recorrente altera a série inteira; ainda não há edição/exclusão isolada de uma ocorrência.

### Nosso Cinema
- Cadastro de vídeos por link HTTPS externo.
- Envio de arquivos de vídeo MP4 ou WebM de até **25 MB**.
- Reprodução dos vídeos disponíveis e remoção de registros.
- Os vídeos enviados ficam em um bucket público do Supabase. Não envie vídeos privados ou que não tenha autorização para compartilhar.

### Backup e sincronização
- Exportação e importação de backup JSON com validação dos dados.
- Sincronização entre aparelhos pelo Supabase quando a integração está disponível.
- Atualização em tempo real por sinal de versão, com consulta periódica como alternativa.
- O backup guarda referências/URLs dos arquivos; não incorpora os bytes das fotos ou vídeos enviados.

## Tecnologias

- HTML, CSS e JavaScript sem framework de interface.
- Supabase: PostgreSQL, Storage, Edge Functions e Realtime.
- Edge Function: `supabase/functions/album-sync/index.ts`.
- Arquivos estáticos e scripts carregados pelo navegador.

## Estrutura principal

| Arquivo/pasta | Responsabilidade |
| --- | --- |
| `index.html` | Estrutura e conteúdo principal do aplicativo. |
| `styles.css` | Estilos, temas, responsividade e acessibilidade. |
| `app.js` | Inicialização, galeria, capítulos, cronômetros e interações principais. |
| `memorias.js` | Dados publicados das memórias e fotografias. |
| `editor.js` | Edição de memórias e gravação/exportação conforme o modo disponível. |
| `experiencias.js` | Experiências, bilhetes, música e sonhos. |
| `novas-experiencias.js` | Calendário do Amor e Nosso Cinema. |
| `privacidade.js` | Exportação, importação e validação de backups. |
| `cloud-config.js` | Configuração pública de conexão com o Supabase. |
| `cloud-bootstrap.js` | Inicialização da integração e sincronização. |
| `foto-otimizador.js` | Otimização local de imagens antes do envio, quando suportada. |
| `manifest.webmanifest` e `sw.js` | Instalação como PWA e cache limitado dos arquivos estáticos. |
| `supabase/migrations/` | Migrações SQL do banco e do Storage. |
| `supabase/functions/album-sync/` | Edge Function usada pelo aplicativo. |
| `.github/workflows/` | Verificações automatizadas do GitHub Actions. |

## Configuração do Supabase

A configuração de conexão do cliente fica em `cloud-config.js` e usa apenas dados públicos próprios para o navegador. A chave publishable/anon não substitui as proteções do servidor.

Para preparar ou revisar o backend, consulte [SUPABASE-SETUP.md](SUPABASE-SETUP.md). As migrações mais recentes incluem:

- `202612290001_calendario_cinema.sql`: tabelas de eventos e vídeos, permissões e bucket público do cinema.
- `202612290002_eventos_recorrentes.sql`: campo de recorrência mensal/anual e compatibilidade com eventos já cadastrados.

A Edge Function `album-sync` precisa estar implantada no projeto Supabase correspondente. Não coloque chaves `service_role`, secrets ou tokens administrativos no código do navegador, no README ou no GitHub.

## Executar localmente

Como o projeto é um site estático, basta servir a pasta do projeto por um servidor HTTP local e abrir o endereço informado pelo servidor. Por exemplo, com Python instalado:

```bash
python -m http.server 8000
```

Depois, acesse `http://localhost:8000`. Algumas funções de navegador, como Service Worker/PWA, exigem contexto seguro; `localhost` é tratado como contexto seguro pelos navegadores modernos.

Sem a configuração do Supabase, a experiência pode funcionar com os dados locais/publicados, mas a sincronização remota, os uploads e as gravações na nuvem não estarão disponíveis.

## Testes automatizados

O workflow [CI — Calendário do Amor e Nosso Cinema](.github/workflows/ci-calendario-cinema.yml) executa verificações em pull requests para a branch `main`:

- Sintaxe JavaScript com `node --check`.
- Verificação de tipos/imports da Edge Function com `deno check`.
- Verificações estruturais básicas da migração SQL.

Para repetir localmente as verificações de JavaScript e da Edge Function:

```bash
node --check novas-experiencias.js
node --check cloud-bootstrap.js
node --check privacidade.js
deno check supabase/functions/album-sync/index.ts
```

Essas verificações não substituem testes manuais no navegador. Depois de publicar alterações, confira o calendário, a recorrência, o cadastro e reprodução de vídeos, o backup e a sincronização em mais de um aparelho.

## Limites e cuidados

- O app não oferece autenticação de usuários nem controle de acesso privado.
- Dados, imagens e vídeos armazenados em buckets públicos podem ser acessados por quem obtiver os endereços.
- Os limites de gravação do backend reduzem abuso, mas não impedem alterações indesejadas.
- Upload de vídeo: MP4/WebM até 25 MB por arquivo.
- Upload de foto: JPG/PNG/WebP até 5 MB, com otimização local quando compatível.
- Backups JSON incluem dados e referências dos arquivos, não uma cópia binária de cada mídia.
- O modo offline depende do cache do navegador e não permite gravar na nuvem sem conexão.
- O histórico privado no Supabase é voltado à recuperação administrativa; não existe restauração pública pelo aplicativo.

## Documentação relacionada

- [Configuração e segurança do Supabase](SUPABASE-SETUP.md)
- [Histórico e etapas do projeto](ROADMAP.md)
- [Repositório no GitHub](https://github.com/Juan262-dev/Declara-o-para-meu-amor)
