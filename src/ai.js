// Integração opcional com a API do Claude (chave do próprio usuário, guardada só neste navegador)
import Anthropic from '@anthropic-ai/sdk';

const MODEL = 'claude-opus-5-5';
const KEY = 'casasim.apikey';

export const getKey = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };
export const setKey = (k) => { try { localStorage.setItem(KEY, k.trim()); } catch { /* sem armazenamento */ } };

function client() {
  if (window.CASASIM_ONLINE) throw new Error('Os recursos de IA só funcionam no arquivo CasaSim.html no seu computador.');
  const apiKey = getKey();
  if (!apiKey) throw new Error('Informe sua chave da API do Claude (console.anthropic.com) para usar a IA.');
  return new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
}

// Envia a requisição com fallback de servidor; se a conta não aceitar o beta, repete sem ele
async function ask({ system, content, schema, effort = 'medium' }) {
  const c = client();
  const base = {
    model: MODEL,
    max_tokens: 16000,
    system,
    output_config: { effort, format: { type: 'json_schema', schema } },
    messages: [{ role: 'user', content }],
  };
  let res;
  try {
    res = await c.beta.messages.create({ ...base, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new Error('Chave da API inválida.');
    if (e instanceof Anthropic.BadRequestError) res = await c.messages.create(base);
    else if (e instanceof Anthropic.RateLimitError) throw new Error('Limite de uso da API atingido. Tente novamente em instantes.');
    else if (e instanceof Anthropic.APIConnectionError) throw new Error('Sem conexão com a API do Claude.');
    else throw e;
  }
  if (res.stop_reason === 'refusal') throw new Error('A IA recusou este pedido. Tente outra imagem ou descrição.');
  if (res.stop_reason === 'max_tokens') throw new Error('A resposta da IA ficou grande demais. Tente um objeto mais simples.');
  const txt = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  return JSON.parse(txt);
}

const num = { type: 'number' };
const PART = {
  type: 'object', additionalProperties: false,
  required: ['shape', 'x', 'y', 'z', 'sx', 'sy', 'sz', 'rx', 'ry', 'rz', 'color', 'slot', 'roughness', 'metalness', 'opacity', 'usePhoto', 'glow'],
  properties: {
    shape: { type: 'string', enum: ['box', 'cylinder', 'sphere', 'cone', 'torus'] },
    x: num, y: num, z: num, sx: num, sy: num, sz: num, rx: num, ry: num, rz: num,
    color: { type: 'string', description: 'cor hex, ex. #a0522d' },
    slot: { type: 'string', enum: ['a', 'b', 'c'] },
    roughness: num, metalness: num, opacity: num,
    usePhoto: { type: 'boolean' }, glow: { type: 'boolean' },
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

const MODEL_SYSTEM = `Você é um modelador 3D para um jogo de construção de casas no estilo The Sims.
Recebe a foto (ou descrição) de um móvel/objeto e o decompõe em primitivas simples para recriá-lo em 3D de forma reconhecível e bonita.
Sistema de coordenadas: metros; origem no chão, no centro da base do objeto; +Y para cima; a FRENTE do objeto aponta para +Z.
Cada peça: x,y,z = CENTRO da peça. sx,sy,sz = tamanho TOTAL nos eixos locais (box: largura/altura/profundidade; cylinder/cone: sx e sz = diâmetro, sy = altura, cone com a ponta para +Y; sphere: diâmetros; torus: anel no plano local XY, sx/sy = diâmetro externo, sz = espessura do tubo).
rx,ry,rz = rotação em graus (Euler XYZ). Nenhuma peça abaixo de y=0.
Use entre 8 e 70 peças, com proporções e dimensões reais (ex.: sofá ~2,0 x 0,9 x 0,85 m; cadeira ~0,45 x 0,5 x 0,9 m).
Cores em hex fiéis à foto. slot agrupa materiais para o usuário recolorir: "a" = material principal, "b" = secundário (pés/estrutura), "c" = detalhes.
colorA/colorB/colorC = cor representativa de cada slot.
usePhoto = true apenas em superfícies planas frontais onde a própria foto serviria de textura (quadro, tela); normalmente false.
glow = true só em partes que emitem luz (lâmpadas). opacity < 1 só para vidro (0.3).
wallMounted = true se o objeto fica preso na parede (quadro, prateleira, TV de parede).
O nome deve ser curto, em português.`;

export async function aiModelObject({ imageB64, mediaType, text }) {
  const content = [];
  if (imageB64) content.push({ type: 'image', source: { type: 'base64', media_type: mediaType || 'image/jpeg', data: imageB64 } });
  content.push({ type: 'text', text: text ? `Modele este objeto: ${text}` : 'Modele o objeto principal desta foto.' });
  return ask({ system: MODEL_SYSTEM, content, schema: MODEL_SCHEMA, effort: 'medium' });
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

const PLAN_SYSTEM = `Você converte imagens de plantas baixas em dados para um jogo de construção estilo The Sims.
Use metros. X cresce para a direita da imagem e Z cresce para BAIXO da imagem. A origem (0,0) é o canto superior esquerdo da construção.
Leia as cotas da planta quando existirem; senão estime pelas proporções (porta padrão = 0,8–0,9 m).
walls: segmentos de parede pelo eixo central, de preferência horizontais ou verticais, com extremidades coincidentes nos encontros (arredonde para 0,05 m). Não duplique paredes.
openings: portas e janelas; "wall" é o índice (base 0) na lista walls, "position" é a distância em metros do início (x1,z1) da parede até o CENTRO da abertura.
rooms: retângulos aproximados de cada cômodo com nome em português e um tipo de piso adequado (banheiro/cozinha = porcelanato ou hidraulico; quartos = assoalho ou taco; área externa = deck).`;

export async function aiFloorPlan({ imageB64, mediaType, notes }) {
  const content = [
    { type: 'image', source: { type: 'base64', media_type: mediaType || 'image/jpeg', data: imageB64 } },
    { type: 'text', text: 'Converta esta planta baixa.' + (notes ? ` Observações do usuário: ${notes}` : '') },
  ];
  return ask({ system: PLAN_SYSTEM, content, schema: PLAN_SCHEMA, effort: 'high' });
}
