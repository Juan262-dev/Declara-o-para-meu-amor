// Endpoint público para leitura E escrita, sem login ou código.
// Escritas passam por validação e limites no banco para reduzir abuso.
// Nunca envie chave secreta do Supabase para o navegador ou GitHub.
import { createClient } from "npm:@supabase/supabase-js@2.86.0";

type Memoria = {
  fotoIndice: number; src: string; legenda: string; data: string | null; relato: string;
};
type Extra = {
  bilhetes: string[];
  musica: { titulo: string; url: string };
  sonhos: { id: string; titulo: string; concluido: boolean }[];
  surpresas: { id: string; titulo: string; mensagem: string; data: string; anual: boolean }[];
};

const BUCKET = "amor-fotos-publicas";
const CINEMA_BUCKET = "amor-cinema-publico";
const VIDEO_MIME: Record<string, string> = { "video/mp4": "mp4", "video/webm": "webm" };
const MIME: Record<string, string> = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp",
};
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_MEMORIES = 40;
const MAX_BILHETES = 50;
const MAX_SONHOS = 50;
const MAX_SURPRESAS = 20;

function json(data: unknown, status = 200, extraHeaders: Record<string, string> = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...extraHeaders },
  });
}

function texto(valor: unknown, limite: number) {
  return typeof valor === "string" ? valor.trim().slice(0, limite + 1) : "";
}

function dataValida(valor: unknown): valor is string | null {
  if (valor === null || valor === "") return true;
  if (typeof valor !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
  const [ano, mes, dia] = valor.split("-").map(Number);
  const checagem = new Date(Date.UTC(ano, mes - 1, dia));
  return checagem.getUTCFullYear() === ano && checagem.getUTCMonth() === mes - 1
    && checagem.getUTCDate() === dia;
}

function urlHttps(valor: string) {
  try {
    const url = new URL(valor);
    return url.protocol === "https:" && !url.username && !url.password && valor.length <= 1200;
  } catch { return false; }
}

function urlFoto(valor: string) {
  return urlHttps(valor) || (
    /^fotos\/[a-zA-Z0-9_./-]+\.(jpg|jpeg|png|webp|gif)$/i.test(valor)
    && !valor.includes("..") && valor.length <= 200
  );
}

function normalizarMemoria(dados: unknown, temArquivo = false): Memoria | null {
  if (!dados || typeof dados !== "object") return null;
  const d = dados as Record<string, unknown>;
  if (!Number.isInteger(d.fotoIndice) || (d.fotoIndice as number) < 0 ||
      (d.fotoIndice as number) >= MAX_MEMORIES ||
      typeof d.legenda !== "string" || !d.legenda.trim() || d.legenda.length > 110 ||
      typeof d.relato !== "string" || d.relato.length > 1600 ||
      typeof d.src !== "string" || (!urlFoto(d.src) && !temArquivo) ||
      !dataValida(d.data)) return null;
  return {
    fotoIndice: d.fotoIndice as number,
    src: d.src, legenda: d.legenda.trim(),
    data: d.data === "" ? null : d.data as string | null,
    relato: d.relato.trim(),
  };
}

function normalizarExtras(dados: unknown): Extra | null {
  if (!dados || typeof dados !== "object") return null;
  const d = dados as Record<string, unknown>;
  if (!Array.isArray(d.bilhetes) || d.bilhetes.length > MAX_BILHETES ||
    d.bilhetes.some(x => typeof x !== "string" || !x.trim() || x.length > 300) ||
    !Array.isArray(d.sonhos) || d.sonhos.length > MAX_SONHOS ||
    d.sonhos.some(x => !x || typeof x !== "object" ||
      typeof x.id !== "string" || x.id.length > 70 ||
      typeof x.titulo !== "string" || !x.titulo.trim() || x.titulo.length > 140 ||
      typeof x.concluido !== "boolean") ||
    !d.musica || typeof d.musica !== "object") return null;

  const musica = d.musica as Record<string, unknown>;
  if (typeof musica.titulo !== "string" || musica.titulo.length > 110 ||
    typeof musica.url !== "string" || musica.url.length > 1200 ||
    (musica.url && (!urlHttps(musica.url) || !musica.titulo.trim()))) return null;

  // Clientes antigos não conhecem "surpresas". A preservação dessas mensagens
  // acontece no POST antes do upsert; não sobrescrever com [] ao atualizar bilhetes.
  const surpresas = d.surpresas === undefined ? [] : d.surpresas;
  if (!Array.isArray(surpresas) || surpresas.length > MAX_SURPRESAS) return null;
  const ids = new Set<string>();
  const validas: Extra["surpresas"] = [];
  for (const item of surpresas) {
    if (!item || typeof item !== "object") return null;
    const a = item as Record<string, unknown>;
    if (typeof a.id !== "string" || !a.id.trim() || a.id.length > 70 ||
      typeof a.titulo !== "string" || !a.titulo.trim() || a.titulo.length > 100 ||
      typeof a.mensagem !== "string" || !a.mensagem.trim() || a.mensagem.length > 600 ||
      typeof a.data !== "string" || !dataValida(a.data) || a.data === "" ||
      typeof a.anual !== "boolean" || ids.has(a.id)) return null;
    ids.add(a.id);
    validas.push({
      id: a.id, titulo: a.titulo.trim(), mensagem: a.mensagem.trim(),
      data: a.data, anual: a.anual,
    });
  }

  return {
    bilhetes: d.bilhetes.map(x => (x as string).trim()),
    sonhos: d.sonhos.map(x => ({
      id: texto(x.id, 70), titulo: texto(x.titulo, 140), concluido: x.concluido === true,
    })),
    musica: { titulo: musica.titulo.trim(), url: musica.url },
    surpresas: validas,
  };
}

function caminhoCinema(valor: string, projetoUrl: string): string | null {
  try {
    const arquivo = new URL(valor);
    const projeto = new URL(projetoUrl);
    const prefixo = `/storage/v1/object/public/${CINEMA_BUCKET}/`;
    if (arquivo.origin !== projeto.origin || !arquivo.pathname.startsWith(prefixo)) return null;
    const caminho = decodeURIComponent(arquivo.pathname.slice(prefixo.length));
    if (!caminho || caminho.includes("..") || caminho.startsWith("/")) return null;
    return caminho;
  } catch { return null; }
}

function assinaturaCorreta(bytes: Uint8Array, mime: string) {
  if (mime === "image/jpeg") return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (mime === "image/png") return bytes.length >= 8
    && [137,80,78,71,13,10,26,10].every((n, i) => bytes[i] === n);
  if (mime === "image/webp") return bytes.length >= 12
    && new TextDecoder().decode(bytes.subarray(0, 4)) === "RIFF"
    && new TextDecoder().decode(bytes.subarray(8, 12)) === "WEBP";
  return false;
}

function chaveServidor() {
  const antiga = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (antiga) return antiga;
  try {
    const novas = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
    const chaveOuNome = typeof novas.default === "string" ? novas.default : "";
    return chaveOuNome.startsWith("sb_secret_")
      ? chaveOuNome
      : (Deno.env.get(chaveOuNome) || "");
  } catch { return ""; }
}

function origemPermitida(req: Request) {
  const restrita = Deno.env.get("ALBUM_ALLOWED_ORIGIN") || "";
  const origem = req.headers.get("origin");
  return !restrita || !origem || origem === restrita;
}

Deno.serve(async (req: Request) => {
  const restrita = Deno.env.get("ALBUM_ALLOWED_ORIGIN") || "";
  const origin = req.headers.get("origin") || "";
  const cors: Record<string, string> = {
    "Access-Control-Allow-Origin": restrita && origin === restrita ? restrita : (restrita || "*"),
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "content-type",
    "Vary": "Origin",
  };

  if (req.method === "OPTIONS") {
    return new Response(null, { status: origemPermitida(req) ? 204 : 403, headers: cors });
  }
  if (!origemPermitida(req)) return json({ erro: "Origem não autorizada." }, 403, cors);
  if (!["GET", "POST"].includes(req.method)) return json({ erro: "Método não permitido." }, 405, cors);

  const url = Deno.env.get("SUPABASE_URL") || "";
  const chave = chaveServidor();
  if (!url || !chave) return json({ erro: "Serviço ainda não configurado." }, 503, cors);
  const supabase = createClient(url, chave, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  try {
    if (req.method === "GET") {
      const [memorias, extras, eventos, cinema] = await Promise.all([
        supabase.from("amor_memorias")
          .select("foto_indice,src,legenda,data,relato").order("foto_indice", { ascending: true }),
        supabase.from("amor_extras").select("bilhetes,musica,sonhos,surpresas").eq("id", 1).maybeSingle(),
        supabase.from("amor_eventos").select("id,titulo,data,descricao,categoria,repeticao").order("data"),
        supabase.from("amor_cinema").select("id,titulo,descricao,tipo,url").order("atualizado_em", { ascending: false }),
      ]);
      if (memorias.error || extras.error || eventos.error || cinema.error) throw new Error("Leitura indisponível.");
      return json({
        memorias: (memorias.data || []).map(row => ({
          fotoIndice: row.foto_indice, src: row.src, legenda: row.legenda,
          data: row.data, relato: row.relato,
        })),
        extras: extras.data || { bilhetes: [], musica: { titulo: "", url: "" }, sonhos: [], surpresas: [] },
        eventos: eventos.data || [], cinema: cinema.data || [],
      }, 200, cors);
    }

    // Sem identificação do visitante: qualquer pessoa com o link pode editar.
    // As tabelas continuam fechadas para anon/authenticated; apenas este endpoint
    // valida e limita a frequência das operações antes de utilizar a chave do servidor.

    const tipo = req.headers.get("content-type") || "";
    let acao = "";
    let corpo: unknown = null;
    let imagem: File | null = null;

    if (tipo.includes("multipart/form-data")) {
      const tamanhoPedido = Number(req.headers.get("content-length") || 0);
      if (tamanhoPedido > 26 * 1024 * 1024) return json({ erro: "Arquivo maior que o limite permitido." }, 413, cors);
      const dados = await req.formData();
      acao = String(dados.get("acao") || "");
      const memoria = dados.get("memoria") ?? dados.get("dados");
      if (typeof memoria !== "string" || memoria.length > 6500) {
        return json({ erro: "Dados inválidos." }, 400, cors);
      }
      corpo = JSON.parse(memoria);
      const arquivo = dados.get("foto") ?? dados.get("video");
      imagem = arquivo instanceof File ? arquivo : null;
    } else if (tipo.includes("application/json")) {
      if (Number(req.headers.get("content-length") || 0) > 30000) {
        return json({ erro: "Pedido grande demais." }, 413, cors);
      }
      const entrada = await req.json();
      acao = entrada?.acao;
      corpo = entrada?.dados;
    } else {
      return json({ erro: "Formato não suportado." }, 415, cors);
    }

    if (acao === "salvar-memoria") {
      const memoria = normalizarMemoria(corpo, Boolean(imagem));
      if (!memoria) return json({ erro: "Preencha todos os campos obrigatórios corretamente." }, 400, cors);

      const { data: existentes, error: erroExistentes } = await supabase
        .from("amor_memorias").select("foto_indice").order("foto_indice");
      if (erroExistentes) throw new Error("Não foi possível consultar as memórias.");
      const indices = new Set((existentes || []).map(row => row.foto_indice));
      if (!indices.has(memoria.fotoIndice) && memoria.fotoIndice !== indices.size) {
        return json({ erro: "Adicione as fotos na sequência do álbum." }, 409, cors);
      }

      // Limite global para reduzir vandalismo e custos. Sem login não há
      // identificação confiável do visitante nem proteção completa contra abuso.
      const { data: podeEditar, error: erroLimite } = await supabase.rpc(
        "amor_reservar_edicao", { p_tipo: "escrita" }
      );
      if (erroLimite) throw new Error("Controle de edições indisponível.");
      if (!podeEditar) return json({
        erro: "Muitas edições em pouco tempo. Tente novamente mais tarde."
      }, 429, cors);

      let arquivoEnviado: string | null = null;
      if (imagem) {
        if (!MIME[imagem.type] || imagem.size > MAX_BYTES || imagem.size < 16) {
          return json({ erro: "Escolha JPG, PNG ou WebP com até 5 MB." }, 400, cors);
        }
        const bytes = new Uint8Array(await imagem.arrayBuffer());
        if (!assinaturaCorreta(bytes, imagem.type)) {
          return json({ erro: "O conteúdo não corresponde ao formato da imagem." }, 400, cors);
        }

        // Buckets são públicos para leitura. Limite uploads para conter custos.
        for (const limiteFoto of ["foto_hora", "foto_dia"]) {
          const { data: podeEnviar, error: erroFoto } = await supabase.rpc(
            "amor_reservar_edicao", { p_tipo: limiteFoto }
          );
          if (erroFoto) throw new Error("Controle de uploads indisponível.");
          if (!podeEnviar) return json({
            erro: "Limite de envio de fotos atingido. Tente novamente mais tarde."
          }, 429, cors);
        }
        arquivoEnviado = crypto.randomUUID() + "." + MIME[imagem.type];
        const upload = await supabase.storage.from(BUCKET).upload(arquivoEnviado, bytes, {
          contentType: imagem.type, upsert: false, cacheControl: "3600",
        });
        if (upload.error) throw new Error("Não foi possível enviar a foto.");
        memoria.src = supabase.storage.from(BUCKET).getPublicUrl(arquivoEnviado).data.publicUrl;
      }

      const gravado = await supabase.from("amor_memorias").upsert({
        foto_indice: memoria.fotoIndice, src: memoria.src, legenda: memoria.legenda,
        data: memoria.data, relato: memoria.relato, atualizado_em: new Date().toISOString(),
      }, { onConflict: "foto_indice" });
      if (gravado.error) {
        if (arquivoEnviado) await supabase.storage.from(BUCKET).remove([arquivoEnviado]);
        throw new Error("Não foi possível salvar a memória.");
      }
      return json({ ok: true, memoria }, 200, cors);
    }

    if (acao === "salvar-extras") {
      const extras = normalizarExtras(corpo);
      if (!extras) return json({ erro: "Bilhetes, música, sonhos ou surpresas inválidos." }, 400, cors);
      // Versões antigas do app salvam somente bilhetes/música/sonhos.
      // Conserva as surpresas agendadas até que um cliente novo as modifique.
      if (corpo && typeof corpo === "object" && !Object.prototype.hasOwnProperty.call(corpo, "surpresas")) {
        const { data: anteriores, error: erroAnteriores } = await supabase
          .from("amor_extras").select("surpresas").eq("id", 1).maybeSingle();
        if (erroAnteriores) throw new Error("Não foi possível preservar as surpresas.");
        extras.surpresas = Array.isArray(anteriores?.surpresas) ? anteriores.surpresas : [];
      }
      const { data: podeEditar, error: erroLimite } = await supabase.rpc(
        "amor_reservar_edicao", { p_tipo: "escrita" }
      );
      if (erroLimite) throw new Error("Controle de edições indisponível.");
      if (!podeEditar) return json({
        erro: "Muitas edições em pouco tempo. Tente novamente mais tarde."
      }, 429, cors);
      const gravado = await supabase.from("amor_extras").upsert({
        id: 1, ...extras, atualizado_em: new Date().toISOString(),
      }, { onConflict: "id" });
      if (gravado.error) throw new Error("Não foi possível salvar as surpresas.");
      return json({ ok: true }, 200, cors);
    }

    if (acao === "salvar-evento") {
      const d = corpo as Record<string, unknown>;
      const categorias = ["aniversario","passeio","conquista","especial"];
      if (!d || typeof d.id !== "string" || !d.id.trim() || d.id.length > 70 ||
        typeof d.titulo !== "string" || !d.titulo.trim() || d.titulo.length > 100 ||
        !dataValida(d.data) || typeof d.data !== "string" ||
        typeof d.descricao !== "string" || d.descricao.length > 600 ||
        typeof d.categoria !== "string" || !categorias.includes(d.categoria) ||
        !["nenhuma","mensal","anual"].includes(String(d.repeticao ?? "nenhuma"))) {
        return json({ erro: "Preencha os dados do acontecimento corretamente." }, 400, cors);
      }
      const { data: pode, error: limite } = await supabase.rpc("amor_reservar_edicao", { p_tipo: "escrita" });
      if (limite || !pode) return json({ erro: "Limite de edições atingido. Tente mais tarde." }, limite ? 503 : 429, cors);
      const saved = await supabase.from("amor_eventos").upsert({
        id:d.id, titulo:d.titulo.trim(), data:d.data, descricao:d.descricao.trim(),
        categoria:d.categoria, repeticao:d.repeticao ?? "nenhuma", atualizado_em:new Date().toISOString()
      }, {onConflict:"id"});
      if (saved.error) throw new Error("Não foi possível salvar o acontecimento.");
      return json({ok:true},200,cors);
    }

    if (acao === "excluir-evento") {
      const d = corpo as Record<string, unknown>;
      if (!d || typeof d.id !== "string" || d.id.length > 70) return json({erro:"Acontecimento inválido."},400,cors);
      const { data: pode, error: limite } = await supabase.rpc("amor_reservar_edicao", { p_tipo: "escrita" });
      if (limite || !pode) return json({ erro: "Limite de edições atingido. Tente mais tarde." }, limite ? 503 : 429, cors);
      const removed = await supabase.from("amor_eventos").delete().eq("id",d.id);
      if (removed.error) throw new Error("Não foi possível excluir o acontecimento.");
      return json({ok:true},200,cors);
    }

    if (acao === "salvar-cinema-link" || acao === "upload-cinema-video") {
      const d = corpo as Record<string, unknown>;
      if (!d || typeof d.id !== "string" || !d.id.trim() || d.id.length > 70 ||
        typeof d.titulo !== "string" || !d.titulo.trim() || d.titulo.length > 100 ||
        typeof d.descricao !== "string" || d.descricao.length > 500) {
        return json({erro:"Dados do vídeo inválidos."},400,cors);
      }
      const { data: pode, error: limite } = await supabase.rpc("amor_reservar_edicao", { p_tipo: "escrita" });
      if (limite || !pode) return json({ erro: "Limite de edições atingido. Tente mais tarde." }, limite ? 503 : 429, cors);
      let videoUrl = "";
      let tipoItem: "link" | "upload" = "link";
      if (acao === "salvar-cinema-link") {
        if (typeof d.url !== "string" || !urlHttps(d.url)) return json({erro:"Informe um link HTTPS válido."},400,cors);
        videoUrl = d.url;
      } else {
        for (const limiteVideo of ["foto_hora", "foto_dia"]) {
          const { data: podeEnviar, error: erroVideo } = await supabase.rpc("amor_reservar_edicao", { p_tipo: limiteVideo });
          if (erroVideo) throw new Error("Controle de uploads indisponível.");
          if (!podeEnviar) return json({ erro: "Limite de envio de vídeos atingido. Tente novamente mais tarde." }, 429, cors);
        }
        if (!imagem || !VIDEO_MIME[imagem.type] || imagem.size < 128 || imagem.size > 25 * 1024 * 1024) {
          return json({erro:"Escolha um MP4 ou WebM de até 25 MB."},400,cors);
        }
        const bytes = new Uint8Array(await imagem.arrayBuffer());
        const header = new TextDecoder().decode(bytes.subarray(0, 4));
        const webm = bytes.length > 4 && bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3;
        const mp4 = header.length === 4 && new TextDecoder().decode(bytes.subarray(4,8)) === "ftyp";
        const formatoCorreto = imagem.type === "video/webm" ? webm : imagem.type === "video/mp4" ? mp4 : false;
        if (!formatoCorreto) return json({erro:"O arquivo não corresponde ao formato informado."},400,cors);
        const path = crypto.randomUUID()+"."+VIDEO_MIME[imagem.type];
        const upload = await supabase.storage.from(CINEMA_BUCKET).upload(path,bytes,{contentType:imagem.type,upsert:false,cacheControl:"3600"});
        if (upload.error) throw new Error("Não foi possível enviar o vídeo.");
        videoUrl = supabase.storage.from(CINEMA_BUCKET).getPublicUrl(path).data.publicUrl;
        tipoItem = "upload";
      }
      const saved = await supabase.from("amor_cinema").upsert({
        id:d.id,titulo:d.titulo.trim(),descricao:d.descricao.trim(),tipo:tipoItem,url:videoUrl,
        atualizado_em:new Date().toISOString()
      },{onConflict:"id"});
      if (saved.error) {
        if (tipoItem === "upload") {
          const path = caminhoCinema(videoUrl, url);
          if (path) await supabase.storage.from(CINEMA_BUCKET).remove([path]);
        }
        throw new Error("Não foi possível salvar o vídeo.");
      }
      return json({ok:true,tipo:tipoItem,url:videoUrl},200,cors);
    }

    if (acao === "excluir-cinema") {
      const d = corpo as Record<string, unknown>;
      if (!d || typeof d.id !== "string" || !d.id.trim() || d.id.length > 70) {
        return json({erro:"Item inválido."},400,cors);
      }
      const { data: pode, error: limite } = await supabase.rpc("amor_reservar_edicao", { p_tipo: "escrita" });
      if (limite || !pode) return json({ erro: "Limite de edições atingido. Tente mais tarde." }, limite ? 503 : 429, cors);
      const { data: item, error: erroItem } = await supabase.from("amor_cinema")
        .select("id,titulo,descricao,tipo,url").eq("id",d.id).maybeSingle();
      if (erroItem) throw new Error("Não foi possível consultar o item.");
      if (!item) return json({ok:true},200,cors);
      const removed = await supabase.from("amor_cinema").delete().eq("id",d.id);
      if (removed.error) throw new Error("Não foi possível excluir o item.");
      if (item.tipo === "upload") {
        const path = caminhoCinema(item.url, url);
        if (path) {
          const storage = await supabase.storage.from(CINEMA_BUCKET).remove([path]);
          if (storage.error) {
            const restaurado = await supabase.from("amor_cinema").upsert(item,{onConflict:"id"});
            if (restaurado.error) throw new Error("O item foi removido, mas não foi possível limpar o arquivo. É necessária uma verificação administrativa.");
            throw new Error("Não foi possível remover o arquivo; o item foi restaurado.");
          }
        }
      }
      return json({ok:true},200,cors);
    }

    return json({ erro: "Operação desconhecida." }, 400, cors);
  } catch (_erro) {
    return json({ erro: "Não foi possível concluir o pedido. Tente novamente." }, 500, cors);
  }
});
