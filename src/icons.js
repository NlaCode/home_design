// Ícones da interface (Lucide, traço uniforme). Use icon('nome') para obter um <svg>.
// Emojis ficam só onde são conteúdo (ex.: boas-vindas), nunca em controles.
import {
  createElement, MousePointer2, BrickWall, SquareDashed, Grid2x2, DoorOpen, DoorClosed, AppWindow, House, Hammer,
  Sofa, PaintRoller, ImagePlus, Footprints, RotateCcw, RotateCw, Plus, Minus, Crosshair, Trash2, Copy, X,
  CookingPot, Bed, Bath, Laptop, Frame, Lamp, Trees, Utensils, Plug, Images, Warehouse, Circle, FilePlus,
  Save, FolderOpen, ImageDown, Box, Map, Keyboard, Search, Layers, Ruler, Sun, Sunrise, Moon, Undo2, Redo2,
  Camera, Menu, ChevronUp, ChevronDown, RectangleVertical, SquareBottomDashedScissors, PanelBottom, LandPlot,
  Eraser, Pipette, Info, Sparkles, Move, Check, Scissors, Mountain, Lightbulb, Eye, Orbit,
  CloudCheck, Cloud, ChevronLeft, ChevronRight, Settings, CircleHelp, Share2, Star, Palette, FlipHorizontal2,
  Upload, Grid3x3, Maximize, Pencil, Ellipsis, Download, Clapperboard, Square, RectangleHorizontal, ArrowLeft,
  LayoutGrid, PanelLeftClose, Building2, History, SlidersHorizontal, Play, Pause,
} from 'lucide';

const SET = {
  select: MousePointer2, wall: BrickWall, room: SquareDashed, floor: Grid2x2, door: DoorOpen, doorClosed: DoorClosed,
  window: AppWindow, roof: House, erase: Hammer, buy: Sofa, paint: PaintRoller, photo: ImagePlus, walk: Footprints,
  build: Hammer, rotL: RotateCcw, rotR: RotateCw, plus: Plus, minus: Minus, center: Crosshair, trash: Trash2,
  copy: Copy, close: X, garage: Warehouse, circle: Circle, newFile: FilePlus, house: House, save: Save,
  open: FolderOpen, imageDown: ImageDown, box: Box, plan: Map, keyboard: Keyboard, search: Search, layers: Layers,
  ruler: Ruler, sun: Sun, sunrise: Sunrise, moon: Moon, undo: Undo2, redo: Redo2, camera: Camera, menu: Menu,
  up: ChevronUp, down: ChevronDown, wallsUp: RectangleVertical, wallsCut: SquareBottomDashedScissors,
  wallsDown: PanelBottom, lot: LandPlot, eraser: Eraser, pipette: Pipette, info: Info, sparkles: Sparkles,
  move: Move, check: Check, scissors: Scissors, relief: Mountain, bulb: Lightbulb, eye: Eye, orbit: Orbit,
  cloudOk: CloudCheck, cloud: Cloud, back: ChevronLeft, next: ChevronRight, settings: Settings, help: CircleHelp,
  share: Share2, star: Star, style: Palette, flip: FlipHorizontal2, upload: Upload, grid: Grid3x3, fit: Maximize,
  pencil: Pencil, more: Ellipsis, download: Download, render: Clapperboard, square: Square, rect: RectangleHorizontal,
  arrowLeft: ArrowLeft, projects: LayoutGrid, collapse: PanelLeftClose, interior: Sofa, exterior: Trees,
  building: Building2, history: History, sliders: SlidersHorizontal, play: Play, pause: Pause,
  // categorias do catálogo
  sala: Sofa, cozinha: CookingPot, quarto: Bed, banheiro: Bath, escritorio: Laptop, decor: Frame, luz: Lamp,
  externo: Trees, jantar: Utensils, eletrica: Plug, meus: Images,
};

// Escada não existe no Lucide: desenhada no mesmo estilo (24×24, traço 2)
const STAIRS = [['path', { d: 'M3 20h5v-5h5v-5h5V5h3' }], ['path', { d: 'M3 20v-2' }]];

/** Cria um ícone SVG. Decorativo por padrão (aria-hidden); o botão que o contém leva o rótulo. */
export function icon(name, size = 18, cls = '') {
  const node = name === 'stairs' || name === 'estrutura' ? STAIRS : SET[name];
  if (!node) return document.createTextNode('');
  const el = createElement(node);
  el.setAttribute('width', size);
  el.setAttribute('height', size);
  el.setAttribute('aria-hidden', 'true');
  el.setAttribute('focusable', 'false');
  el.classList.add('ic');
  if (cls) el.classList.add(cls);
  return el;
}
