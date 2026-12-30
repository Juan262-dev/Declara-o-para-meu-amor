// Etapa 4: backup, restauração e publicação assistida.
// GitHub Pages não protege conteúdo publicado; no modo nuvem, salva automaticamente.
(() => {
  'use strict';

  const config = window.albumEditorConfig;
  const experiencias = window.albumExperiencias;
  const nuvem = window.albumCloud;
  const get = id => document.getElementById(id);
  if (!config || !experiencias || !get('baixarBackup')) return;

  const mensagens = get('privacidadeStatus');
  const confirmacao = get('confirmarPublicacao');
  const botaoMemorias = get('baixarPublicacaoMemorias');
  const botaoSurpresas = get('baixarPublicacaoSurpresas');
  const resumo = get('resumoPublicacao');
  const botaoBackup = get('baixarBackup');
  const inputBackup = get('restaurarBackup');
  const publicados = window.albumSurpresas || { bilhetes: [], musica: {}, sonhos: [] };
  const novasEndpoint = window.albumCloudConfig?.projectUrl
    ? window.albumCloudConfig.projectUrl.replace(/\/+$/, '') + '/functions/v1/album-sync' : '';

  async function buscarNovasExperiencias() {
    if (!nuvem?.enabled || !novasEndpoint) return { eventos: [], cinema: [] };
    const resposta = await fetch(novasEndpoint, { cache: 'no-store' });
    if (!resposta.ok) throw new Error('Não foi possível incluir o Calendário e o Cinema no backup.');
    const dados = await resposta.json();
    return { eventos: dados.eventos || [], cinema: dados.cinema || [] };
  }

  function validarNovasExperiencias(data) {
    if (!data?.novasExperiencias) return null; // backups v1 preservam o Calendário e o Cinema atuais.
    const novas = data.novasExperiencias;
    if (!Array.isArray(novas.eventos) || novas.eventos.length > 300 ||
        !Array.isArray(novas.cinema) || novas.cinema.length > 100) {
      throw new Error('O backup contém dados inválidos do Calendário ou do Cinema.');
    }
    const idsEventos = new Set();
    const eventos = novas.eventos.map(item => {
      if (!item || typeof item.id !== 'string' || !item.id.trim() || item.id.length > 70 ||
          idsEventos.has(item.id) || typeof item.titulo !== 'string' || !item.titulo.trim() ||
          item.titulo.length > 100 || !dataValida(item.data) || !item.data ||
          typeof item.descricao !== 'string' || item.descricao.length > 600 ||
          !['nenhuma','mensal','anual'].includes(item.repeticao || 'nenhuma') ||
          !['aniversario','passeio','conquista','especial'].includes(item.categoria)) {
        throw new Error('O backup contém um acontecimento inválido.');
      }
      idsEventos.add(item.id);
      return { id:item.id, titulo:item.titulo.trim(), data:item.data,
        descricao:item.descricao.trim(), categoria:item.categoria, repeticao:item.repeticao || 'nenhuma' };
    });
    const idsCinema = new Set();
    const cinema = novas.cinema.map(item => {
      if (!item || typeof item.id !== 'string' || !item.id.trim() || item.id.length > 70 ||
          idsCinema.has(item.id) || typeof item.titulo !== 'string' || !item.titulo.trim() ||
          item.titulo.length > 100 || typeof item.descricao !== 'string' || item.descricao.length > 500 ||
          !['link','upload'].includes(item.tipo) || typeof item.url !== 'string' ||
          !experiencias.linkSeguro(item.url)) {
        throw new Error('O backup contém um item inválido do Cinema.');
      }
      idsCinema.add(item.id);
      return { id:item.id, titulo:item.titulo.trim(), descricao:item.descricao.trim(),
        tipo:item.tipo, url:item.url };
    });
    return { eventos, cinema };
  }

  async function enviarNovaExperiencia(acao, dados) {
    const resposta = await fetch(novasEndpoint, { method:'POST',
      headers:{'Content-Type':'application/json'}, body:JSON.stringify({acao,dados}), cache:'no-store' });
    const retorno = await resposta.json().catch(() => ({}));
    if (!resposta.ok) throw new Error(retorno.erro || 'Não foi possível restaurar o Calendário e o Cinema.');
  }

  const texto = (valor, limite) => typeof valor === 'string' ? valor.trim().slice(0, limite) : '';

  function dataValida(valor) {
    if (valor === null || valor === '') return true;
    if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
    const [ano, mes, dia] = valor.split('-').map(Number);
    const obj = new Date(ano, mes - 1, dia);
    return obj.getFullYear() === ano && obj.getMonth() === mes - 1 && obj.getDate() === dia;
  }

  function urlFotoValida(valor) {
    if (typeof valor !== 'string' || valor.length > 1200) return false;
    if (/^https:\/\//i.test(valor)) {
      try {
        const url = new URL(valor);
        return url.protocol === 'https:' && !url.username && !url.password;
      } catch (_) { return false; }
    }
    return /^fotos\/[a-zA-Z0-9_./-]+\.(jpg|jpeg|png|webp|gif)$/i.test(valor)
      && valor.length <= 200 && !valor.includes('..');
  }

  function detalhesMemorias() {
    return (window.albumMemorias || []).map(item => ({
      fotoIndice: item.fotoIndice,
      data: item.data || null,
      relato: texto(item.relato, 1600),
      legenda: texto(item.legenda, 110),
      src: texto(item.src, 1200)
    }));
  }

  function validarMemorias(registros) {
    if (!Array.isArray(registros) || registros.length < 5 || registros.length > config.limiteFotos) {
      throw new Error('O backup precisa conter as cinco fotos originais e respeitar o limite do álbum.');
    }
    const indices = new Set();
    const validados = registros.map(item => {
      if (!item || !Number.isInteger(item.fotoIndice) || item.fotoIndice < 0 ||
        item.fotoIndice >= config.limiteFotos || indices.has(item.fotoIndice)) {
        throw new Error('Os números das fotos no backup são inválidos ou repetidos.');
      }
      indices.add(item.fotoIndice);
      if (typeof item.legenda !== 'string' || !item.legenda.trim() || item.legenda.length > 110 ||
        typeof item.relato !== 'string' || item.relato.length > 1600 ||
        !urlFotoValida(item.src) || !dataValida(item.data)) {
        throw new Error('O backup contém uma foto, data, legenda ou relato inválido.');
      }
      return {
        fotoIndice: item.fotoIndice, legenda: item.legenda.trim(),
        data: item.data || null, relato: item.relato.trim(), src: item.src
      };
    }).sort((a, b) => a.fotoIndice - b.fotoIndice);
    if (validados.some((item, indice) => item.fotoIndice !== indice)) {
      throw new Error('As fotografias do backup precisam estar numeradas sem lacunas a partir de zero.');
    }
    return validados;
  }

  function validarExtras(data) {
    if (!data || typeof data !== 'object' || !Array.isArray(data.bilhetes)
      || !Array.isArray(data.sonhos) || !data.musica || typeof data.musica !== 'object') {
      throw new Error('O backup não contém a lista de surpresas esperada.');
    }
    if (data.bilhetes.length > 50 || data.sonhos.length > 50 ||
        data.bilhetes.some(valor => typeof valor !== 'string' || !valor.trim() || valor.length > 300) ||
        data.sonhos.some(valor => !valor || typeof valor.id !== 'string' || valor.id.length > 70 ||
          typeof valor.titulo !== 'string' || !valor.titulo.trim() || valor.titulo.length > 140 ||
          typeof valor.concluido !== 'boolean')) {
      throw new Error('O backup possui bilhetes ou sonhos fora dos limites.');
    }
    const titulo = data.musica.titulo;
    const url = data.musica.url;
    if (typeof titulo !== 'string' || titulo.length > 110 ||
      typeof url !== 'string' || url.length > 1200 ||
      (url && (!experiencias.linkSeguro(url) || !titulo.trim()))) {
      throw new Error('O link ou título da música no backup é inválido.');
    }
    // Backups antigos não têm surpresas programadas: preserva as atuais.
    const atuais = experiencias.ler().surpresas || [];
    const programadas = data.surpresas === undefined ? atuais : data.surpresas;
    if (!Array.isArray(programadas) || programadas.length > 20) {
      throw new Error('O backup possui um número inválido de cartinhas programadas.');
    }
    const ids = new Set();
    if (programadas.some(item => {
      if (!item || typeof item.id !== 'string' || !item.id || item.id.length > 70 ||
          ids.has(item.id) || typeof item.titulo !== 'string' || !item.titulo.trim() ||
          item.titulo.length > 100 || typeof item.mensagem !== 'string' ||
          !item.mensagem.trim() || item.mensagem.length > 600 || !dataValida(item.data) ||
          !item.data || typeof item.anual !== 'boolean') return true;
      ids.add(item.id);
      return false;
    })) throw new Error('O backup possui cartinhas ou datas programadas inválidas.');
    return experiencias.normalizar({ ...data, surpresas: programadas });
  }

  function mostrarStatus(mensagem, erro = false) {
    mensagens.textContent = mensagem;
    mensagens.dataset.erro = erro ? 'true' : 'false';
  }

  function baixarArquivo(nome, conteudo, mime) {
    const arquivo = new Blob([conteudo], { type: mime });
    const url = URL.createObjectURL(arquivo);
    const link = document.createElement('a');
    link.href = url;
    link.download = nome;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  function atualizarResumo() {
    const mems = detalhesMemorias();
    const extras = experiencias.ler();
    resumo.textContent = mems.length + ' fotos, ' +
      mems.filter(m => m.relato).length + ' relatos, ' +
      new Set([...(Array.isArray(publicados.bilhetes) ? publicados.bilhetes : []), ...extras.bilhetes]).size +
      ' bilhetes no total, ' + extras.sonhos.length +
      ' sonhos, ' + (extras.surpresas?.length || 0) + ' cartinhas programadas e ' +
      (extras.musica.url ? 'um link de música' : 'nenhum link de música') +
      (nuvem?.enabled
        ? '. No modo nuvem, alterações salvas são públicas para visitantes do álbum.'
        : '. Só os arquivos que você enviar ao GitHub serão publicados.');
  }
  atualizarResumo();

  // Estado seguro por padrão, inclusive se os botões forem criados sem o atributo disabled.
  botaoMemorias.disabled = !confirmacao.checked;
  botaoSurpresas.disabled = !confirmacao.checked;
  confirmacao.addEventListener('change', () => {
    atualizarResumo();
    botaoMemorias.disabled = !confirmacao.checked;
    botaoSurpresas.disabled = !confirmacao.checked;
  });

  botaoBackup.addEventListener('click', async () => {
    try {
      const novasExperiencias = await buscarNovasExperiencias();
      const dados = {
        tipo: 'nossa-historia-infinita-backup',
        versao: 2,
        exportadoEm: new Date().toISOString(),
        memorias: detalhesMemorias(),
        experiencias: experiencias.ler(),
        novasExperiencias
      };
      baixarArquivo('backup-nossa-historia-infinita.json', JSON.stringify(dados, null, 2), 'application/json;charset=utf-8');
      mostrarStatus('Backup baixado com lembranças, sonhos, Calendário e Cinema. Guarde-o em local seguro.');
    } catch (erro) { mostrarStatus(erro.message || 'Não foi possível criar o backup.', true); }
  });

  botaoMemorias.addEventListener('click', () => {
    if (!confirmacao.checked) return;
    try {
      const dados = validarMemorias(detalhesMemorias());
      const script = '// Memórias publicadas no App do Meu Amor.\n' +
        'window.albumMemorias = Object.freeze(' + JSON.stringify(dados, null, 2) + ');\n';
      baixarArquivo('memorias.js', script, 'text/javascript;charset=utf-8');
      mostrarStatus('memorias.js baixado. Revise as informações antes de publicar no GitHub.');
    } catch (erro) { mostrarStatus(erro.message, true); }
  });

  botaoSurpresas.addEventListener('click', () => {
    if (!confirmacao.checked) return;
    const extras = experiencias.ler();
    const bilhetesPublicados = Array.isArray(publicados.bilhetes) ? publicados.bilhetes : [];
    const dados = {
      bilhetes: [...new Set([...bilhetesPublicados, ...extras.bilhetes])],
      musica: extras.musica,
      sonhos: extras.sonhos,
      surpresas: extras.surpresas
    };
    try {
      validarExtras({ bilhetes: extras.bilhetes, musica: extras.musica, sonhos: extras.sonhos,
          surpresas: extras.surpresas });
      const script = '// Surpresas publicadas no App do Meu Amor.\n' +
        'window.albumSurpresas = Object.freeze(' + JSON.stringify(dados, null, 2) + ');\n';
      baixarArquivo('surpresas-data.js', script, 'text/javascript;charset=utf-8');
      mostrarStatus('surpresas-data.js baixado. Revise os bilhetes e sonhos antes de publicar.');
    } catch (erro) { mostrarStatus(erro.message, true); }
  });

  inputBackup.addEventListener('change', async () => {
    const arquivo = inputBackup.files?.[0];
    if (!arquivo) return;
    if (!config.armazenamentoDisponivel || !experiencias.armazenamentoDisponivel) {
      mostrarStatus(nuvem?.enabled
        ? 'A nuvem está indisponível: reconecte antes de restaurar o backup.'
        : 'Este navegador não permite guardar os dados restaurados.', true);
      inputBackup.value = '';
      return;
    }
    if (arquivo.size > 600000) {
      mostrarStatus('O arquivo é grande demais para um backup deste álbum (máximo 600 KB).', true);
      inputBackup.value = '';
      return;
    }
    try {
      const dados = JSON.parse(await arquivo.text());
      if (dados?.tipo !== 'nossa-historia-infinita-backup' || ![1, 2].includes(dados?.versao)) {
        throw new Error('Selecione um backup JSON exportado por este aplicativo.');
      }
      const memorias = validarMemorias(dados.memorias);
      const extras = validarExtras(dados.experiencias);
      const novasExperiencias = validarNovasExperiencias(dados);
      if (!window.confirm('Restaurar este backup? As edições locais deste aparelho serão substituídas. Nenhum arquivo do GitHub será alterado.')) {
        inputBackup.value = '';
        return;
      }
      if (nuvem?.enabled) {
        if (!nuvem.online) throw new Error('A nuvem está indisponível. O backup não foi restaurado.');
        // Cada gravação é validada e limitada pelo servidor, sem código de edição.
        // Se a conexão cair no meio, parte do backup poderá já ter sido aplicada.
        mostrarStatus('Restaurando backup na nuvem. Não feche esta página…');
        for (const memoria of memorias) await nuvem.saveMemory(memoria);
        await nuvem.saveExtras(extras);
        if (novasExperiencias) {
          const atuais = await buscarNovasExperiencias();
          const idsEventos = new Set(novasExperiencias.eventos.map(item => item.id));
          const idsCinema = new Set(novasExperiencias.cinema.map(item => item.id));
          for (const item of atuais.eventos) {
            if (!idsEventos.has(item.id)) await enviarNovaExperiencia('excluir-evento', { id:item.id });
          }
          for (const item of atuais.cinema) {
            if (!idsCinema.has(item.id)) await enviarNovaExperiencia('excluir-cinema', { id:item.id });
          }
          for (const evento of novasExperiencias.eventos) await enviarNovaExperiencia('salvar-evento', evento);
          for (const item of novasExperiencias.cinema) {
            // Uploads já existentes mantêm o arquivo e sua referência pública.
            const existente = atuais.cinema.find(atual => atual.id === item.id && atual.tipo === 'upload' && atual.url === item.url);
            if (!existente) await enviarNovaExperiencia('salvar-cinema-link', { ...item, url:item.url });
          }
        }
        mostrarStatus('Backup sincronizado na nuvem. Atualizando o álbum…');
        window.location.reload();
        return;
      }

      const anteriorMemorias = window.localStorage.getItem(config.storageKey);
      const anteriorExtras = window.localStorage.getItem(experiencias.storageKey);
      try {
        window.localStorage.setItem(config.storageKey, JSON.stringify(memorias));
        window.localStorage.setItem(experiencias.storageKey, JSON.stringify(extras));
      } catch (erro) {
        // Restaura o estado anterior caso a segunda gravação falhe.
        try {
          if (anteriorMemorias === null) window.localStorage.removeItem(config.storageKey);
          else window.localStorage.setItem(config.storageKey, anteriorMemorias);
          if (anteriorExtras === null) window.localStorage.removeItem(experiencias.storageKey);
          else window.localStorage.setItem(experiencias.storageKey, anteriorExtras);
        } catch (_) { /* armazenamento pode estar bloqueado */ }
        throw new Error('Não foi possível guardar este backup no aparelho.');
      }
      mostrarStatus('Backup restaurado neste aparelho. Atualizando o álbum...');
      window.location.reload();
    } catch (erro) {
      mostrarStatus(erro.message || 'Não foi possível ler o backup.', true);
    } finally {
      inputBackup.value = '';
    }
  });
})();
