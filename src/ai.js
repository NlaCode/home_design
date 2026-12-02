// Integração opcional com IA (chave do próprio usuário, guardada só neste navegador).
// Dois provedores: Gemini (Google, plano gratuito) e Claude (Anthropic, pago).
import Anthropic from '@anthropic-ai/sdk';

const MODEL = 'claude-opus-5-5';

// Gemini: modelos gratuitos, do mais capaz ao mais leve. Usa o primeiro que a conta aceitar.
export const GEMINI_MODELS = ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite'];
const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models';

// Gancho de teste (sem gastar): no console, defina CasaSim.fakeAI = { analise: {...}, modelo: {...}, plano: {...} }
// e as funções de IA devolvem esses objetos em vez de chamar a API (vale para os dois provedores).
// Ver docs/05-guia-de-desenvolvimento.md.
const fake = (k) => window.CasaSim?.fakeAI?.[k];
const KEY = 'casasim.apikey';
const GKEY = 'casasim.geminikey';
const PKEY = 'casasim.ai.provider';
const GMODEL = 'casasim.geminimodel';

const lsGet = (k) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* sem armazenamento */ } };

export const getKey = () => lsGet(KEY);
export const setKey = (k) => lsSet(KEY, k.trim());
export const getGeminiKey = () => lsGet(GKEY);
export const setGeminiKey = (k) => lsSet(GKEY, k.trim());

/** 'gemini' | 'claude'. Sem escolha salva: Gemini, a menos que já exista uma chave do Claude. */
export function getProvider() {
  const p = lsGet(PKEY);
  if (p === 'gemini' || p === 'claude') return p;
  return getKey() ? 'claude' : 'gemini';
}
export const setProvider = (p) => { if (p === 'gemini' || p === 'claude') lsSet(PKEY, p); };
/** Chave do provedor selecionado. */
export const getActiveKey = () => (getProvider() === 'gemini' ? getGeminiKey() : getKey());
export const setActiveKey = (k) => (getProvider() === 'gemini' ? setGeminiKey(k) : setKey(k));

/** Texto explicando por que a IA não pode ser usada agora, ou '' quando está liberada. */
export function aiBlocked() {
  if (window.CasaSim?.fakeAI) return '';
  if (window.CASASIM_ONLINE) return 'A IA só funciona no arquivo CasaSim.html no seu computador (a versão online não permite).';
  if (!getActiveKey()) return getProvider() === 'gemini'
    ? 'Cole sua chave do Gemini (grátis, no Google AI Studio) para usar a IA.'
    : 'Cole sua chave da API do Claude para usar a IA.';
  return '';
}

function client() {
  if (window.CASASIM_ONLINE) throw new Error('Os recursos de IA só funcionam no arquivo CasaSim.html no seu computador.');
  const apiKey = getKey();
  if (!apiKey) throw new Error('Informe sua chave da API do Claude (console.anthropic.com) para usar a IA.');
  return new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
}

const MSG_BIG = 'A resposta da IA ficou grande demais. Tente um objeto mais simples.';
const MSG_REFUSAL = 'A IA recusou este pedido. Tente outra imagem ou descrição.';

// Envia a requisição com fallback de servidor; se a conta não aceitar o beta, repete sem ele.
// stream: true usa streaming (respostas longas); onText(textoParcial) é chamado a cada trecho.
async function askClaude({ system, content, schema, effort, maxTokens, stream, onText }) {
  const c = client();
  const base = {
    model: MODEL,
    max_tokens: maxTokens,
    system,
    output_config: { effort, format: { type: 'json_schema', schema } },
    messages: [{ role: 'user', content }],
  };
  const run = async (api, extra) => {
    if (!stream) return api.create({ ...base, ...extra });
    const st = api.stream({ ...base, ...extra });
    if (onText) st.on('text', (_d, snapshot) => onText(snapshot));
    return st.finalMessage();
  };
  let res;
  try {
    res = await run(c.beta.messages, { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new Error('Chave da API inválida.');
    if (e instanceof Anthropic.BadRequestError) res = await run(c.messages, {});
    else if (e instanceof Anthropic.RateLimitError) throw new Error('Limite de uso da API atingido. Tente novamente em instantes.');
    else if (e instanceof Anthropic.APIConnectionError) throw new Error('Sem conexão com a API do Claude.');
    else throw e;
  }
  if (res.stop_reason === 'refusal') throw new Error(MSG_REFUSAL);
  if (res.stop_reason === 'max_tokens') throw new Error(MSG_BIG);
  const txt = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  return JSON.parse(txt);
}

// ---------------- Gemini ----------------

/** JSON Schema -> subconjunto aceito pelo Gemini (tipos em maiúsculas, sem additionalProperties etc.). */
export function toGeminiSchema(s) {
  if (!s || typeof s !== 'object') return s;
  const o = {};
  if (s.type) o.type = String(s.type).toUpperCase();
  if (s.description) o.description = s.description;
  if (s.enum) o.enum = s.enum.slice();
  if (s.required) o.required = s.required.slice();
  if (s.items) o.items = toGeminiSchema(s.items);
  if (s.properties) {
    o.properties = {};
    for (const [k, v] of Object.entries(s.properties)) o.properties[k] = toGeminiSchema(v);
    const keys = Object.keys(s.properties);
    const req = (s.required || []).filter((k) => keys.includes(k));
    o.propertyOrdering = [...req, ...keys.filter((k) => !req.includes(k))];
  }
  return o;
}

// formato do Claude (usado pelas funções abaixo) -> partes do Gemini
const toGeminiParts = (content) => content.map((b) => (b.type === 'image'
  ? { inline_data: { mime_type: b.source.media_type, data: b.source.data } }
  : { text: b.text }));

const hideKey = (t, key) => (key ? String(t).split(key).join('***') : String(t));

// Lê a resposta em SSE ("data: {...}"), acumulando o texto; onText(textoAcumulado) a cada trecho.
async function readSSE(res, onText) {
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '', raw = '', text = '', finish = '', block = '';
  const feed = (line) => {
    line = line.trim();
    if (!line.startsWith('data:')) return;
    const data = line.slice(5).trim();
    if (!data || data === '[DONE]') return;
    let j; try { j = JSON.parse(data); } catch { return; }
    take(j);
  };
  const take = (j) => {
    block = j.promptFeedback?.blockReason || block;
    const cand = j.candidates?.[0];
    if (cand?.finishReason) finish = cand.finishReason;
    const t = (cand?.content?.parts || []).map((p) => p.text || '').join('');
    if (t) { text += t; onText?.(text); }
  };
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    const chunk = dec.decode(value, { stream: true });
    raw += chunk;
    buf += chunk;
    const lines = buf.split('\n');
    buf = lines.pop();
    lines.forEach(feed);
  }
  feed(buf + dec.decode());
  // erro/bloqueio às vezes vem como JSON puro, sem linhas 'data:'
  if (!text && !finish && !block) { try { [].concat(JSON.parse(raw)).forEach(take); } catch { /* não era JSON */ } }
  return { text, finish, block };
}

async function geminiCall(model, key, body, stream, onText) {
  let res;
  try {
    res = await fetch(`${GEMINI_URL}/${model}:${stream ? 'streamGenerateContent?alt=sse' : 'generateContent'}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify(body),
    });
  } catch { throw new Error('Sem conexão com a API do Gemini.'); }
  if (!res.ok) {
    let msg = '', status = '';
    try { const j = await res.json(); msg = j.error?.message || ''; status = j.error?.status || ''; } catch { /* sem corpo */ }
    if (res.status === 404 || status === 'NOT_FOUND' || /model.*not found|not found.*model/i.test(msg)) { const e = new Error('modelo indisponível'); e.notFound = true; throw e; }
    if (res.status === 429) throw new Error('Limite do plano gratuito do Gemini atingido. Tente de novo em alguns minutos.');
    if (res.status === 403 || (res.status === 400 && /api key|API_KEY/i.test(msg + status))) throw new Error('Chave do Gemini inválida ou sem permissão.');
    if (res.status === 400) throw new Error(`O Gemini não aceitou o pedido${msg ? `: ${hideKey(msg, key).slice(0, 160)}` : ' (erro 400).'}`);
    throw new Error(`O Gemini está com problemas agora (erro ${res.status}). Tente de novo em instantes.`);
  }
  let out;
  try {
    if (stream) out = await readSSE(res, onText);
    else {
      const j = await res.json();
      const cand = j.candidates?.[0];
      out = { text: (cand?.content?.parts || []).map((p) => p.text || '').join(''), finish: cand?.finishReason || '', block: j.promptFeedback?.blockReason || '' };
    }
  } catch { throw new Error('Sem conexão com a API do Gemini.'); }
  if (out.block) throw new Error(MSG_REFUSAL);
  if (out.finish === 'MAX_TOKENS') throw new Error(MSG_BIG);
  if (/SAFETY|PROHIBITED|BLOCKLIST|SPII|RECITATION/.test(out.finish)) throw new Error(MSG_REFUSAL);
  return out.text;
}

async function askGemini({ system, content, schema, maxTokens, stream, onText }) {
  if (window.CASASIM_ONLINE) throw new Error('Os recursos de IA só funcionam no arquivo CasaSim.html no seu computador.');
  const key = getGeminiKey();
  if (!key) throw new Error('Informe sua chave do Gemini (aistudio.google.com/apikey) para usar a IA.');
  const body = {
    system_instruction: { parts: [{ text: system }] },
    contents: [{ role: 'user', parts: toGeminiParts(content) }],
    generationConfig: { responseMimeType: 'application/json', responseSchema: toGeminiSchema(schema), maxOutputTokens: maxTokens },
  };
  // começa pelo último modelo que funcionou; se a conta não o tiver (404), tenta o próximo da lista
  const saved = lsGet(GMODEL);
  const order = GEMINI_MODELS.includes(saved) ? [saved, ...GEMINI_MODELS.filter((m) => m !== saved)] : GEMINI_MODELS;
  let txt = null;
  for (const model of order) {
    try { txt = await geminiCall(model, key, body, stream, onText); lsSet(GMODEL, model); break; }
    catch (e) { if (!e.notFound) throw e; }
  }
  if (txt === null) throw new Error('Nenhum modelo gratuito do Gemini está disponível para esta chave.');
  try { return JSON.parse(txt); } catch { throw new Error('O Gemini devolveu uma resposta incompleta. Tente de novo.'); }
}

// Ponto único das funções de IA: roteia pelo provedor escolhido.
async function ask({ system, content, schema, effort = 'medium', maxTokens = 16000, stream = false, onText }) {
  const args = { system, content, schema, effort, maxTokens, stream, onText };
  return getProvider() === 'gemini' ? askGemini(args) : askClaude(args);
}

const num = { type: 'number' };
const PART = {
  type: 'object', additionalProperties: false,
  required: ['shape', 'x', 'y', 'z', 'sx', 'sy', 'sz', 'rx', 'ry', 'rz', 'color', 'slot', 'roughness', 'metalness', 'opacity', 'usePhoto', 'glow', 't', 'n', 'dx', 'dy', 'dz'],
  properties: {
    shape: { type: 'string', enum: ['box', 'cylinder', 'sphere', 'cone', 'torus', 'frame', 'slats'] },
    x: num, y: num, z: num, sx: num, sy: num, sz: num, rx: num, ry: num, rz: num,
    color: { type: 'string', description: 'cor hex, ex. #a0522d' },
    slot: { type: 'string', enum: ['a', 'b', 'c'] },
    roughness: num, metalness: num, opacity: num,
    usePhoto: { type: 'boolean' }, glow: { type: 'boolean' },
    t: num, n: { type: 'integer' }, dx: num, dy: num, dz: num,
  },
};
const MODEL_SCHEMA = {
  type: 'object', additionalProperties: false,
  required: ['name', 'width', 'depth', 'height', 'wallMounted', 'colorA', 'colorB', 'colorC', 'parts'],
  properties: {
    name: { type: 'string' }, width: num, depth: num, height: num, wallMounted: { type: 'boolean' },
    colorA: { type: 'string' }, colorB: { type: 'string' }, colorC: { type: 'string' },
    parts: { type: 'array', items: PART },
  },
};

const MODEL_SYSTEM = `Você é um modelador 3D para um programa de projeto e decoração de casas em 3D.
Recebe a foto (ou descrição) de um móvel/objeto e o decompõe em primitivas simples para recriá-lo em 3D de forma reconhecível e bonita.
Sistema de coordenadas: metros; origem no chão, no centro da base do objeto; +Y para cima; a FRENTE do objeto aponta para +Z.
Cada peça: x,y,z = CENTRO da peça. sx,sy,sz = tamanho TOTAL nos eixos locais (box: largura/altura/profundidade; cylinder/cone: sx e sz = diâmetro, sy = altura, cone com a ponta para +Y; sphere: diâmetros; torus: anel no plano local XY, sx/sy = diâmetro externo, sz = espessura do tubo).
rx,ry,rz = rotação em graus (Euler XYZ). Nenhuma peça abaixo de y=0.
Use entre 10 e 140 peças, com proporções e dimensões reais (ex.: sofá ~2,0 x 0,9 x 0,85 m; cadeira ~0,45 x 0,5 x 0,9 m).
REPETIÇÃO: elementos repetidos DEVEM usar "n" (número de cópias, 1 = só uma) com o deslocamento "dx","dy","dz" (metros entre cópias consecutivas; a primeira cópia fica em x,y,z). Assim o detalhe custa poucas peças. Ex.: vidros em grade de 3 colunas x 5 linhas = uma linha de vidros com n=3 e dx=largura do vidro+barra, emitida uma vez por linha (y diferente), ou uma peça por coluna com n=5 e dy. Ripas, degraus, tábuas, balaústres: use n. Para o que não repete, n=1 e dx=dy=dz=0.
Formas extras: "frame" = moldura retangular oca, sx x sy externos, sz de profundidade e barras de espessura "t" (batentes, caixilhos, molduras de espelho/quadro). "slats" = painel de lâminas inclinadas (veneziana/persiana) que preenche sx x sy x sz, lâminas de altura "t" (~0,015 a 0,02 m) inclinadas ~30° e espaçadas ~t*2,2; neste caso "n" > 0 força o número de lâminas e n=0 calcula sozinho. "t" vale 0 nas outras formas.
Vidro = box fino com opacity 0.3 e cor perto de #cfe8f5. Use os tons de madeira/cor da foto. Sempre inclua, quando existirem: batente/moldura, folhas, travessas e montantes (barras do caixilho), maçanetas, dobradiças e fechadura.
Mantenha o objeto centralizado em x=0 e com a frente em +Z.
Cores em hex fiéis à foto. slot agrupa materiais para o usuário recolorir: "a" = material principal, "b" = secundário (pés/estrutura), "c" = detalhes.
colorA/colorB/colorC = cor representativa de cada slot.
usePhoto = true apenas em superfícies planas frontais onde a própria foto serviria de textura (quadro, tela); normalmente false.
glow = true só em partes que emitem luz (lâmpadas). opacity < 1 só para vidro (0.3).
wallMounted = true se o objeto fica preso na parede (quadro, prateleira, TV de parede).
O nome deve ser curto, em português.`;

const OPENING_NOTE = `
ESTE OBJETO É UMA ABERTURA DE PAREDE (porta ou janela): a origem fica no CENTRO DO CHÃO da abertura; o tamanho total é exatamente largura x altura; a folha/vidro fica centralizada na espessura da parede (z = 0); nada pode ficar fora da caixa da abertura.`;

// onProgress(msg): textos curtos em português ('Desenhando as peças…', 'X peças')
export async function aiModelObject({ imageB64, mediaType, text, alvo, comoAbertura, onProgress }) {
  if (fake('modelo')) { onProgress?.('Modelo de teste'); return structuredClone(fake('modelo')); }
  const content = [];
  if (imageB64) content.push({ type: 'image', source: { type: 'base64', media_type: mediaType || 'image/jpeg', data: imageB64 } });
  const user = alvo ? `Modele exatamente este item da foto: ${alvo}. Ignore o resto da imagem.`
    : text ? `Modele este objeto: ${text}` : 'Modele o objeto principal desta foto.';
  content.push({ type: 'text', text: user });
  let last = 0;
  if (onProgress) onProgress('Desenhando as peças…');
  const onText = onProgress ? (snap) => {
    const n = (snap.match(/"shape"/g) || []).length;
    if (n !== last) { last = n; onProgress(`${n} ${n === 1 ? 'peça' : 'peças'}`); }
  } : null;
  return ask({ system: MODEL_SYSTEM + (comoAbertura ? OPENING_NOTE : ''), content, schema: MODEL_SCHEMA, effort: 'medium', maxTokens: 32000, stream: true, onText });
}

const ANALYSIS_SCHEMA = {
  type: 'object', additionalProperties: false,
  required: ['cena', 'itens'],
  properties: {
    cena: { type: 'string' },
    itens: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false,
        required: ['nome', 'tipo', 'descricao', 'larguraCm', 'alturaCm', 'profundidadeCm', 'cores', 'caixa', 'modo', 'porque'],
        properties: {
          nome: { type: 'string' },
          tipo: { type: 'string', enum: ['movel', 'porta', 'janela', 'piso', 'parede', 'tecido', 'decoracao', 'outro'] },
          descricao: { type: 'string' },
          larguraCm: num, alturaCm: num, profundidadeCm: num,
          cores: { type: 'array', items: { type: 'string' } },
          caixa: { type: 'object', additionalProperties: false, required: ['x0', 'y0', 'x1', 'y1'], properties: { x0: num, y0: num, x1: num, y1: num } },
          modo: { type: 'string', enum: ['ai', 'opening', 'cutout', 'panel', 'textura', 'template', 'tapete'] },
          porque: { type: 'string' },
        },
      },
    },
  },
};

const ANALYSIS_SYSTEM = `Você é um assistente de um programa de projeto e decoração de casas em 3D. O usuário envia uma foto (ambiente, móvel, porta, janela, piso...) e você lista o que nela vale a pena recriar no jogo.
Liste até 6 itens relevantes, o maior e mais útil primeiro. Para cada um:
- nome curto em português e descricao rica para modelagem 3D: material, número de folhas, número de vidros/divisões, ferragens (maçaneta, dobradiça, fechadura), cor, acabamento.
- larguraCm, alturaCm, profundidadeCm: dimensões reais estimadas em cm, usando referências arquitetônicas (folha de porta ~80 a 90 cm de largura e 210 cm de altura; ladrilho de piso 40 a 60 cm; assento de sofá ~45 cm de altura; janela comum ~120 x 120 cm).
- cores: de 1 a 3 cores hex fiéis à foto.
- caixa: recorte do item na foto em frações de 0 a 1 (x0,y0 = canto superior esquerdo; x1,y1 = canto inferior direito).
- modo: "opening" para portas e janelas que pertencem a uma parede; "ai" para móveis/objetos a modelar em 3D; "textura" para superfícies de piso/parede; "cutout" só para objetos planos isolados em fundo limpo; "panel" para quadros/pôsteres; "template" quando é uma peça de mobília padrão; "tapete" para tapetes.
- porque: uma frase curta em português explicando a sugestão.
cena: uma frase em português dizendo o que a foto mostra.`;

// Retorna { cena, itens: [{ nome, tipo, descricao, larguraCm, alturaCm, profundidadeCm, cores, caixa: {x0,y0,x1,y1}, modo, porque }] }
export async function aiAnalyzePhoto({ imageB64, mediaType }) {
  if (fake('analise')) return structuredClone(fake('analise'));
  const content = [
    { type: 'image', source: { type: 'base64', media_type: mediaType || 'image/jpeg', data: imageB64 } },
    { type: 'text', text: 'Analise esta foto e liste os itens que valem ser recriados.' },
  ];
  return ask({ system: ANALYSIS_SYSTEM, content, schema: ANALYSIS_SCHEMA, effort: 'medium' });
}

const PLAN_SCHEMA = {
  type: 'object', additionalProperties: false,
  required: ['walls', 'openings', 'rooms'],
  properties: {
    walls: {
      type: 'array',
      items: { type: 'object', additionalProperties: false, required: ['x1', 'z1', 'x2', 'z2'], properties: { x1: num, z1: num, x2: num, z2: num } },
    },
    openings: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false, required: ['wall', 'type', 'position', 'width'],
        properties: { wall: { type: 'integer' }, type: { type: 'string', enum: ['porta', 'portadupla', 'portavidro', 'portagaragem', 'arco', 'janela', 'janelagrande', 'basculante'] }, position: num, width: num },
      },
    },
    rooms: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false, required: ['name', 'x1', 'z1', 'x2', 'z2', 'floor'],
        properties: { name: { type: 'string' }, x1: num, z1: num, x2: num, z2: num, floor: { type: 'string', enum: ['assoalho', 'porcelanato', 'xadrez', 'hidraulico', 'carpete', 'marmore', 'taco', 'deck'] } },
      },
    },
  },
};

const PLAN_SYSTEM = `Você converte imagens de plantas baixas em dados para um programa de projeto de casas em 3D.
Use metros. X cresce para a direita da imagem e Z cresce para BAIXO da imagem. A origem (0,0) é o canto superior esquerdo da construção.
Leia as cotas da planta quando existirem; senão estime pelas proporções (porta padrão = 0,8–0,9 m).
walls: segmentos de parede pelo eixo central, de preferência horizontais ou verticais, com extremidades coincidentes nos encontros (arredonde para 0,05 m). Não duplique paredes.
openings: portas e janelas; "wall" é o índice (base 0) na lista walls, "position" é a distância em metros do início (x1,z1) da parede até o CENTRO da abertura.
rooms: retângulos aproximados de cada cômodo com nome em português e um tipo de piso adequado (banheiro/cozinha = porcelanato ou hidraulico; quartos = assoalho ou taco; área externa = deck).`;

export async function aiFloorPlan({ imageB64, mediaType, notes }) {
  if (fake('plano')) return structuredClone(fake('plano'));
  const content = [
    { type: 'image', source: { type: 'base64', media_type: mediaType || 'image/jpeg', data: imageB64 } },
    { type: 'text', text: 'Converta esta planta baixa.' + (notes ? ` Observações do usuário: ${notes}` : '') },
  ];
  return ask({ system: PLAN_SYSTEM, content, schema: PLAN_SCHEMA, effort: 'high' });
}
