import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronRight,
  Crown,
  Home,
  Info,
  Maximize,
  Pause,
  Play,
  RotateCcw,
  Settings2,
  ShieldCheck,
  Sparkles,
  Volume2,
  Vibrate,
  X,
  Zap,
  Waves,
  Sun,
  Hand,
} from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Brand, Gem, GemRing, HexDefs, PieceArt } from "@/components/hexa-art";
import {
  CENTER,
  LAYOUTS,
  canPlace,
  fromPoint,
  generatePieces,
  hasMoves,
  key,
  layoutBounds,
  layoutForStage,
  place,
  position,
  stageForScore,
  stageObstacles,
  stageTarget,
  targets,
  type Board,
  type Hex,
  type Layout,
  type Piece,
} from "@/lib/hexa-engine";

import beachScene from "@/assets/hexa-beach.asset.json";
import sunsetScene from "@/assets/hexa-sunset.asset.json";
import lagoonScene from "@/assets/hexa-lagoon.asset.json";
import { TUTORIAL_TARGETS, isTutorialTarget, tutorialSetup } from "@/lib/hexa-tutorial";
const SCENES = [
  { url: beachScene.url, name: "Praia tropical" },
  { url: sunsetScene.url, name: "Pôr do sol" },
  { url: lagoonScene.url, name: "Lagoa mágica" },
];

type Screen = "home" | "game" | "over";
type Drag = {
  piece: Piece;
  index: number;
  x: number;
  y: number;
  startX: number;
  startY: number;
  moved: boolean;
  touch: boolean;
};
type Burst = { id: number; removed: Board; points: number; lines: number; multiplier: number };
const format = (n: number) => n.toLocaleString("pt-BR");
const HOME_LAYOUT = LAYOUTS[0]!;
const HOME_ANGLE = HOME_LAYOUT.angles[0] ?? 0;
const HOME_BOX = layoutBounds(HOME_LAYOUT.cells, HOME_ANGLE);
const DEMO: Board = {
  "-2,-3": "pink",
  "-1,-3": "pink",
  "-3,-2": "pink",
  "-3,-1": "pink",
  "0,-3": "lime",
  "1,-3": "lime",
  "0,-2": "lime",
  "3,-3": "cyan",
  "4,-3": "cyan",
  "3,-2": "cyan",
  "2,-1": "orange",
  "1,0": "orange",
  "2,0": "orange",
  "0,1": "orange",
  "3,-1": "purple",
  "3,0": "purple",
  "2,1": "purple",
  "-5,3": "yellow",
  "-4,3": "yellow",
  "-4,2": "yellow",
  "1,3": "blue",
  "2,3": "blue",
  "2,2": "blue",
};

type HoverStore = {
  get: () => Hex | null;
  set: (cell: Hex | null) => void;
  subscribe: (listener: () => void) => () => void;
};
/** Keeps the cell under the finger outside React state, so dragging repaints only the preview. */
function createHoverStore(): HoverStore {
  let value: Hex | null = null;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set: (cell) => {
      if (value?.q === cell?.q && value?.r === cell?.r) return;
      value = cell;
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
const noHover = () => null;
const cellOf = (k: string): Hex => {
  const [q, r] = k.split(",").map(Number);
  return { q: q ?? 0, r: r ?? 0 };
};
const PreviewLayer = memo(function PreviewLayer({
  store,
  piece,
  board,
  layout,
}: {
  store: HoverStore;
  piece: Piece | null;
  board: Board;
  layout: Layout;
}) {
  const at = useSyncExternalStore(store.subscribe, store.get, noHover);
  if (!piece || !at) return null;
  const ok = canPlace(board, piece, at, layout);
  return (
    <g className="preview-layer" data-testid="preview" data-valid={ok}>
      {targets(piece, at)
        .filter((c) => layout.keys.has(key(c)))
        .map((c) => (
          <g key={key(c)}>
            {!board[key(c)] && (
              <Gem cell={c} id="board" color={piece.color} opacity={ok ? 0.55 : 0.2} />
            )}
            <GemRing cell={c} className={`preview-ring ${ok ? "ok" : "bad"}`} />
          </g>
        ))}
    </g>
  );
});
const BoardCells = memo(function BoardCells({
  layout,
  board,
  targetKey,
  pickable,
  onPick,
}: {
  layout: Layout;
  board: Board;
  targetKey: string | null;
  pickable: boolean;
  onPick: (cell: Hex) => void;
}) {
  return (
    <>
      {layout.cells.map((c) => {
        const k = key(c),
          color = board[k];
        return (
          <g
            key={k}
            data-testid={`cell-${k}`}
            role="button"
            aria-label={`Célula ${c.q}, ${c.r}${color ? ", ocupada" : ", livre"}`}
            tabIndex={pickable && !color ? 0 : -1}
            onClick={() => onPick(c)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onPick(c);
              }
            }}
          >
            <Gem
              cell={c}
              id="board"
              {...(color ? { color } : {})}
              className={targetKey === k ? "tutorial-target" : ""}
            />
          </g>
        );
      })}
    </>
  );
});

export default function HexaGame({
  startMode,
  onHome,
}: { startMode?: "game" | "tutorial"; onHome?: () => void } = {}) {
  const [screen, setScreen] = useState<Screen>("home");
  const autoStarted = useRef(false);
  function goHome() {
    if (onHome) onHome();
    else setScreen("home");
  }
  const [tutorialInvite, setTutorialInvite] = useState(false);
  const [training, setTraining] = useState(false);
  const [tutorialStep, setTutorialStep] = useState(0);
  const [tutorialDone, setTutorialDone] = useState(false);
  const [demo, setDemo] = useState<{
    startX: number;
    startY: number;
    endX: number;
    endY: number;
  } | null>(null);
  const [sceneOffset, setSceneOffset] = useState(0);
  const [dynamicScenes, setDynamicScenes] = useState(true);
  const [ended, setEnded] = useState(false);
  const [shapeOffset, setShapeOffset] = useState(0);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (ready && startMode && !autoStarted.current) {
      autoStarted.current = true;
      start(startMode === "tutorial");
    }
  }, [ready, startMode]);

  const [board, setBoard] = useState<Board>({});
  const [pieces, setPieces] = useState<(Piece | null)[]>([]);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(0),
    [initialBest, setInitialBest] = useState(0);
  const [round, setRound] = useState(1),
    [streak, setStreak] = useState(0);
  const [paused, setPaused] = useState(false),
    [settings, setSettings] = useState(false),
    [help, setHelp] = useState(false);
  const [sound, setSound] = useState(true),
    [haptics, setHaptics] = useState(true);
  const [selected, setSelected] = useState<number | null>(null),
    [hover] = useState(createHoverStore);
  const [drag, setDrag] = useState<Drag | null>(null),
    [burst, setBurst] = useState<Burst | null>(null);
  const [message, setMessage] = useState(""),
    [placed, setPlaced] = useState<string[]>([]);
  const [saveWarning, setSaveWarning] = useState(false);
  const svgRef = useRef<SVGSVGElement>(null),
    dragRef = useRef<Drag | null>(null);
  const boardGroupRef = useRef<SVGGElement>(null);
  const fxRef = useRef<SVGSVGElement>(null);
  const dragFrame = useRef<number | null>(null);
  const dragMatrix = useRef<DOMMatrix | null>(null);
  const dragScaleRef = useRef(0.7);
  const dragSvgRef = useRef<SVGSVGElement>(null);
  const audioRef = useRef<AudioContext | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const burstTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stage = stageForScore(score);
  const layout = layoutForStage(stage + shapeOffset);
  const later = (fn: () => void, delay: number) => {
    timers.current.push(setTimeout(fn, delay));
  };
  useEffect(() => {
    try {
      const n = Number(localStorage.getItem("hexa-neon-best"));
      if (Number.isFinite(n) && n >= 0) setBest(n);
      const p = localStorage.getItem("hexa-neon-preferences");
      if (p) {
        const v = JSON.parse(p) as { sound?: boolean; haptics?: boolean };
        setSound(v.sound !== false);
        setHaptics(v.haptics !== false);
      }
    } catch {
      setSaveWarning(true);
    }
    setReady(true);
    return () => {
      timers.current.forEach(clearTimeout);
      if (dragFrame.current !== null) cancelAnimationFrame(dragFrame.current);
      void audioRef.current?.close();
    };
  }, []);
  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem("hexa-neon-best", String(best));
      localStorage.setItem("hexa-neon-preferences", JSON.stringify({ sound, haptics }));
    } catch {
      setSaveWarning(true);
    }
  }, [best, sound, haptics, ready]);
  useEffect(() => {
    const visibility = () => {
      if (document.hidden && screen === "game") {
        setPaused(true);
        dragRef.current = null;
        setDrag(null);
        hover.set(null);
      }
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && screen === "game" && !settings && !help) setPaused((p) => !p);
    };
    document.addEventListener("visibilitychange", visibility);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      document.removeEventListener("keydown", escape);
    };
  }, [screen, settings, help]);
  function feedback(clear = false) {
    if (haptics && "vibrate" in navigator) navigator.vibrate(clear ? [20, 25, 35] : 12);
    if (!sound) return;
    try {
      const audio = audioRef.current ?? new AudioContext();
      audioRef.current = audio;
      void audio.resume();
      const osc = audio.createOscillator(),
        gain = audio.createGain();
      osc.connect(gain);
      gain.connect(audio.destination);
      osc.type = "sine";
      osc.frequency.setValueAtTime(clear ? 620 : 380, audio.currentTime);
      osc.frequency.exponentialRampToValueAtTime(clear ? 1200 : 680, audio.currentTime + 0.12);
      gain.gain.setValueAtTime(0.055, audio.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.18);
      osc.start();
      osc.stop(audio.currentTime + 0.2);
    } catch {
      /* Audio is optional on unsupported browsers. */
    }
  }
  function start(asTutorial = false) {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setEnded(false);
    const setup = asTutorial ? tutorialSetup() : null;
    setTraining(asTutorial);
    setTutorialStep(0);
    setTutorialDone(false);
    setTutorialInvite(false);
    setDemo(null);
    if (asTutorial) setSceneOffset(0);
    setShapeOffset(asTutorial ? 0 : Math.floor(Math.random() * LAYOUTS.length));
    setBoard(setup?.board ?? {});
    setPieces(setup?.pieces ?? generatePieces(1));
    setRound(1);
    setScore(0);
    setStreak(0);
    setInitialBest(best);
    setSelected(null);
    hover.set(null);
    setDrag(null);
    dragRef.current = null;
    setBurst(null);
    setPlaced([]);
    setMessage("");
    setPaused(false);
    setScreen("game");
  }
  function commit(piece: Piece, index: number, at: Hex) {
    if (ended || paused || settings || help || screen !== "game") return;
    if (training && !isTutorialTarget(tutorialStep, index, at)) {
      setMessage("Use a peça e o espaço destacados no tutorial");
      later(() => setMessage(""), 1500);
      return;
    }
    const result = place(board, piece, at, streak, layout);
    if (!result) {
      setMessage("Esse espaço não está livre");
      later(() => setMessage(""), 1500);
      return;
    }
    feedback(result.lines > 0);
    const nextScore = score + result.points;
    const advanced = stageForScore(nextScore) > stage;
    const nextLayout = advanced ? layoutForStage(stage + 1 + shapeOffset) : layout;
    const nextStage = advanced ? stage + 1 : stage;
    const nextBoard = advanced ? stageObstacles(nextLayout, nextStage) : result.board;
    setBoard(nextBoard);
    setScore(nextScore);
    if (advanced) {
      setMessage(`Fase ${stage + 1} · ${nextLayout.name}`);
      later(() => setMessage(""), 2200);
    }
    if (!training) setBest((b) => Math.max(b, nextScore));
    setStreak(result.streak);
    setPlaced(targets(piece, at).map(key));
    later(() => setPlaced([]), 450);
    if (burstTimer.current) clearTimeout(burstTimer.current);
    setBurst({
      id: Date.now(),
      removed: advanced ? { ...result.board, ...result.removed } : result.removed,
      points: result.points,
      lines: result.lines,
      multiplier: result.multiplier,
    });
    burstTimer.current = setTimeout(() => setBurst(null), 1200);
    timers.current.push(burstTimer.current);
    let nextPieces = pieces.map((p, i) => (i === index ? null : p));
    if (training) {
      setDemo(null);
      setTutorialStep((step) => step + 1);
      if (nextPieces.every((p) => p === null)) {
        setEnded(true);
        later(() => setTutorialDone(true), 1200);
      }
    } else if (nextPieces.every((p) => p === null)) {
      nextPieces = generatePieces(round + 1, Math.random, nextStage);
      setRound((r) => r + 1);
    }
    setPieces(nextPieces);
    setSelected(null);
    hover.set(null);
    if (!training && !hasMoves(nextBoard, nextPieces, nextLayout)) {
      setEnded(true);
      later(() => setScreen("over"), 1000);
    }
  }
  function showDemo() {
    const target = TUTORIAL_TARGETS[tutorialStep];
    const matrix = boardGroupRef.current?.getScreenCTM();
    const slot = document.querySelector(`[data-testid="piece-${tutorialStep}"]`);
    if (!target || !matrix || !slot) return;
    const start = slot.getBoundingClientRect();
    const p = position(target);
    const end = new DOMPoint(p.x, p.y).matrixTransform(matrix);
    setDemo({
      startX: start.x + start.width / 2,
      startY: start.y + start.height / 2,
      endX: end.x,
      endY: end.y,
    });
  }
  function point(x: number, y: number): Hex | null {
    const inverse = dragMatrix.current ?? boardGroupRef.current?.getScreenCTM()?.inverse();
    if (!inverse) return null;
    const p = new DOMPoint(x, y).matrixTransform(inverse);
    return fromPoint(p.x, p.y);
  }
  function begin(e: ReactPointerEvent<HTMLButtonElement>, piece: Piece, index: number) {
    if (ended || paused || settings || help) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    syncFx();
    dragMatrix.current = boardGroupRef.current?.getScreenCTM()?.inverse() ?? null;
    const matrix = svgRef.current?.getScreenCTM();
    dragScaleRef.current = matrix ? Math.hypot(matrix.a, matrix.b) : 0.7;
    const next: Drag = {
      piece,
      index,
      x: e.clientX,
      y: e.clientY,
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
      touch: e.pointerType === "touch",
    };
    dragRef.current = next;
    setDrag(next);
    setSelected(index);
    hover.set(null);
  }
  function move(e: ReactPointerEvent<HTMLButtonElement>) {
    const d = dragRef.current;
    if (!d) return;
    const next = {
      ...d,
      x: e.clientX,
      y: e.clientY,
      moved: d.moved || Math.hypot(e.clientX - d.startX, e.clientY - d.startY) > 6,
    };
    dragRef.current = next;
    if (dragFrame.current === null) {
      dragFrame.current = requestAnimationFrame(() => {
        dragFrame.current = null;
        const latest = dragRef.current;
        if (!latest) return;
        setDrag((previous) => (previous && previous.moved === latest.moved ? previous : latest));
        if (dragSvgRef.current) dragSvgRef.current.style.transform = dragTransform(latest);
        if (latest.moved) {
          const at = point(latest.x, latest.y - (latest.touch ? 68 : 35));
          hover.set(at);
        }
      });
    }
  }
  function release() {
    const d = dragRef.current;
    if (dragFrame.current !== null) cancelAnimationFrame(dragFrame.current);
    dragFrame.current = null;
    dragRef.current = null;
    setDrag(null);
    if (d?.moved) {
      const at = point(d.x, d.y - (d.touch ? 68 : 35));
      if (at) commit(d.piece, d.index, at);
    }
    hover.set(null);
    dragMatrix.current = null;
  }
  const active = selected !== null ? pieces[selected] : null;
  const pickRef = useRef<(cell: Hex) => void>(() => {});
  pickRef.current = (cell) => {
    if (active && selected !== null && !paused && !settings && !help) commit(active, selected, cell);
  };
  const onPick = useCallback((cell: Hex) => pickRef.current(cell), []);
  const tutorialTarget = training ? TUTORIAL_TARGETS[tutorialStep] : undefined;
  const targetKey = tutorialTarget ? key(tutorialTarget) : null;
  const newBest = !training && score > initialBest && score > 0;
  const sceneIndex =
    ((dynamicScenes && screen !== "home" ? round - 1 : 0) + sceneOffset) % SCENES.length;
  const scene = SCENES[sceneIndex] ?? SCENES[0]!;
  const turn = (dynamicScenes ? round - 1 : 0) + sceneOffset;
  const angle = layout.angles[turn % layout.angles.length] ?? 0;
  const box = useMemo(() => layoutBounds(layout.cells, angle), [layout, angle]);
  /* Effects and the drag preview paint on their own layer, so the board itself is not redrawn. */
  const syncFx = useCallback(() => {
    const base = svgRef.current,
      fx = fxRef.current,
      area = base?.parentElement;
    if (!base || !fx || !area) return;
    const a = area.getBoundingClientRect(),
      b = base.getBoundingClientRect();
    fx.style.left = `${b.left - a.left}px`;
    fx.style.top = `${b.top - a.top}px`;
    fx.style.width = `${b.width}px`;
    fx.style.height = `${b.height}px`;
  }, []);
  useLayoutEffect(() => {
    syncFx();
    const base = svgRef.current;
    if (!base?.parentElement || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(syncFx);
    observer.observe(base);
    observer.observe(base.parentElement);
    return () => observer.disconnect();
  }, [syncFx, screen, box]);
  const dragScale = dragScaleRef.current;
  function dragTransform(value: Drag) {
    const scale = dragScaleRef.current;
    return `translate3d(${value.x - CENTER * scale}px, ${value.y - (value.touch ? 68 : 35) - CENTER * scale}px, 0)`;
  }
  return (
    <main className="hexa-universe" data-testid={ready ? "game-ready" : "game-loading"}>
      <div className="scenery" aria-hidden="true">
        {SCENES.map((item, i) => (
          <img
            key={item.name}
            src={item.url}
            width={1008}
            height={1792}
            alt=""
            fetchPriority={i === 0 ? "high" : "low"}
            className={`scene-image ${sceneIndex === i ? "active" : ""}`}
          />
        ))}
        <div className="scene-shade" />
      </div>
      <section className={`game-shell screen-${screen}`} aria-label="HEXA NEON">
        <header className="game-header">
          <button
            className="brand-button"
            aria-label="Voltar ao início"
            onClick={() => (screen === "game" ? setPaused(true) : goHome())}
          >
            <Brand />
          </button>
          <div className="header-actions">
            <div className="best-pill">
              <Crown size={14} />
              <span>{format(best)}</span>
            </div>
            <button
              className="icon-button"
              aria-label="Configurações"
              onClick={() => setSettings(true)}
            >
              <Settings2 size={19} />
            </button>
          </div>
        </header>
        <div className="scene-label" data-testid="scene-name">
          <Waves size={15} />
          {scene.name}
          {screen === "home" && (
            <button aria-label="Trocar cenário" onClick={() => setSceneOffset((n) => n + 1)}>
              <ChevronRight size={18} />
            </button>
          )}
        </div>
        {screen === "home" ? (
          <div className="home-content">
            <div className="home-intro">
              <span className="vacation-tag">
                <Waves size={17} /> Seu momento de diversão
              </span>
              <h1>
                Boas ondas.
                <br />
                <span>Grandes jogadas.</span>
              </h1>
            </div>
            <div className="home-board">
              <svg
                viewBox={`${HOME_BOX.x} ${HOME_BOX.y} ${HOME_BOX.width} ${HOME_BOX.height}`}
                aria-label="Ilustração de peças neon no tabuleiro"
              >
                <HexDefs id="home" />
                <g transform={`rotate(${HOME_ANGLE} 215 215)`}>
                  {HOME_LAYOUT.cells.map((c) => (
                    <Gem
                      key={key(c)}
                      cell={c}
                      id="home"
                      {...(DEMO[key(c)] ? { color: DEMO[key(c)]! } : {})}
                    />
                  ))}
                </g>
              </svg>
            </div>
            <div className="home-bottom">
              <button className="play-button" onClick={() => start()} disabled={!ready}>
                <Play size={20} fill="currentColor" />
                <span>JOGAR</span>
                <ArrowRight size={20} />
              </button>
              <div className="home-record">
                <Crown size={16} />
                <span>SEU RECORDE</span>
                <strong>{format(best)}</strong>
              </div>
              <button className="how-button" onClick={() => setHelp(true)}>
                <Info size={14} /> Como jogar <ChevronRight size={14} />
              </button>
              <button
                className="how-button"
                onClick={() => setTutorialInvite(true)}
                disabled={!ready}
              >
                <Hand size={16} /> Tutorial guiado <ChevronRight size={14} />
              </button>
            </div>
          </div>
        ) : (
          <>
            {training ? (
              <div className="tutorial-bubble" role="status">
                <span>TUTORIAL · {Math.min(tutorialStep + 1, 3)} DE 3 · SEM APOSTA</span>
                <strong>
                  {tutorialStep === 0
                    ? "Vamos encaixar sua primeira peça!"
                    : tutorialStep === 1
                      ? "Boa! Agora encaixe a segunda peça."
                      : tutorialStep === 2
                        ? "Complete a linha com a última peça."
                        : "Você completou uma linha!"}
                </strong>
                <p>
                  Arraste a peça destacada até o espaço luminoso. Ou toque na peça e depois no
                  espaço.
                </p>
                {tutorialStep < 3 && (
                  <button onClick={showDemo}>
                    <Hand size={15} /> Ver demonstração
                  </button>
                )}
              </div>
            ) : (
              <div className="score-section">
                <span className="eyebrow">PONTOS</span>
                <div className="score-value" data-testid="score">
                  {format(score)}
                </div>
                <div className="score-subtitle record-active">
                  {newBest && (
                    <>
                      <Crown size={14} /> Recorde ·
                    </>
                  )}
                  <span data-testid="stage">
                    Fase {stage} · meta {format(stageTarget(stage))}
                  </span>
                </div>
              </div>
            )}
            <div className="board-area">
              <svg
                ref={svgRef}
                className="game-board"
                viewBox={`${box.x} ${box.y} ${box.width} ${box.height}`}
                aria-label={`Tabuleiro ${layout.name}`}
                data-testid="board"
                data-layout={layout.name}
              >
                <HexDefs id="board" />
                <g
                  ref={boardGroupRef}
                  key={`${layout.name}-${angle}`}
                  className="board-turn"
                  data-testid="board-angle"
                  transform={`rotate(${angle} 215 215)`}
                >
                  <BoardCells
                    layout={layout}
                    board={board}
                    targetKey={targetKey}
                    pickable={Boolean(active)}
                    onPick={onPick}
                  />
                </g>
              </svg>
              <svg
                ref={fxRef}
                className="board-fx"
                viewBox={`${box.x} ${box.y} ${box.width} ${box.height}`}
                aria-hidden="true"
              >
                <g transform={`rotate(${angle} 215 215)`}>
                  <PreviewLayer store={hover} piece={active ?? null} board={board} layout={layout} />
                  {burst &&
                    Object.entries(burst.removed).map(([k, color]) => {
                      const [q, r] = k.split(",").map(Number),
                        cell = { q: q ?? 0, r: r ?? 0 },
                        p = position(cell);
                      return (
                        <g key={`${burst.id}-${k}`}>
                          <Gem cell={cell} id="board" color={color} className="clearing" />
                          {Array.from({ length: 5 }, (_, i) => (
                            <circle
                              key={i}
                              cx={p.x}
                              cy={p.y}
                              r={2 + (i % 2)}
                              fill={`var(--${color})`}
                              className="particle"
                              style={
                                {
                                  "--dx": `${Math.cos(i * 1.26) * 55}px`,
                                  "--dy": `${Math.sin(i * 1.26) * 55}px`,
                                } as CSSProperties
                              }
                            />
                          ))}
                        </g>
                      );
                    })}
                  {placed.map((k) => (
                    <GemRing key={k} cell={cellOf(k)} className="placed-ring" />
                  ))}
                </g>
              </svg>
              {burst && (
                <div key={burst.id} className={`points-toast ${burst.lines ? "combo-toast" : ""}`}>
                  {burst.lines > 0 && (
                    <span>
                      {burst.lines > 1 ? `${burst.lines} LINHAS · ` : ""}COMBO ×{burst.multiplier}
                    </span>
                  )}
                  <strong>+{burst.points}</strong>
                </div>
              )}
              {message && (
                <div
                  className={`invalid-toast ${message.startsWith("Fase") ? "stage-toast" : ""}`}
                  role="status"
                >
                  {message}
                </div>
              )}
            </div>
            <div className="tray-section">
              <div className="tray-heading">
                <span>{active ? "Toque no encaixe ou arraste" : "Escolha sua próxima peça"}</span>
              </div>
              <div className="piece-tray">
                {pieces.map((piece, i) => (
                  <button
                    key={piece?.id ?? `empty-${i}`}
                    className={`piece-slot ${training && tutorialStep === i ? "tutorial-piece" : ""} ${selected === i ? "selected" : ""} ${!piece ? "used" : ""} ${drag?.moved && drag.index === i ? "drag-source" : ""}`}
                    aria-label={
                      piece
                        ? `Peça ${i + 1}, ${piece.cells.length} hexágonos`
                        : `Peça ${i + 1} utilizada`
                    }
                    data-testid={`piece-${i}`}
                    disabled={!piece || ended || (training && tutorialStep !== i)}
                    onPointerDown={(e) => piece && begin(e, piece, i)}
                    onPointerMove={move}
                    onPointerUp={release}
                    onPointerCancel={() => {
                      dragRef.current = null;
                      setDrag(null);
                      hover.set(null);
                    }}
                    onKeyDown={(e) => {
                      if (piece && (e.key === "Enter" || e.key === " ")) {
                        e.preventDefault();
                        setSelected(i);
                      }
                    }}
                  >
                    {piece ? <PieceArt piece={piece} angle={angle} /> : <Check size={22} />}
                    <span className="slot-dot" />
                  </button>
                ))}
              </div>
              <p className="game-hint">
                {streak > 0 ? (
                  <>
                    <Zap size={12} /> Sequência ativa · multiplicador ×{Math.min(streak, 5)}
                  </>
                ) : (
                  <>Complete uma linha para liberar espaço</>
                )}
              </p>
            </div>
            <footer className="game-footer">
              <button className="icon-button" aria-label="Como jogar" onClick={() => setHelp(true)}>
                <Info size={22} />
              </button>
              <button className="pause-button" onClick={() => setPaused(true)}>
                <Pause size={17} fill="currentColor" /> Pausar
              </button>
              <button
                className="icon-button"
                aria-label="Trocar cenário"
                onClick={() => {
                  if (!dragRef.current) setSceneOffset((n) => n + 1);
                }}
              >
                <Sun size={23} />
              </button>
            </footer>
          </>
        )}
        {saveWarning && (
          <p className="save-warning" role="status">
            O navegador bloqueou o salvamento local do recorde.
          </p>
        )}
      </section>
      {drag?.moved && (
        <svg
          ref={dragSvgRef}
          className="drag-piece"
          viewBox="0 0 430 430"
          style={{
            width: 430 * dragScale,
            height: 430 * dragScale,
            left: 0,
            top: 0,
            transform: dragTransform(dragRef.current ?? drag),
          }}
          aria-hidden="true"
        >
          <HexDefs id="drag" />
          <g transform={`rotate(${angle} 215 215)`}>
            {drag.piece.cells.map((c, i) => (
              <Gem key={i} cell={c} color={drag.piece.color} id="drag" />
            ))}
          </g>
        </svg>
      )}
      <Dialog open={paused} onOpenChange={setPaused}>
        <DialogContent className="neon-dialog">
          <div className="modal-symbol">
            <Pause size={30} />
          </div>
          <DialogTitle data-slot="dialog-title">Uma pausa para respirar.</DialogTitle>
          <DialogDescription data-slot="dialog-description">
            Seu universo fica exatamente onde você deixou.
          </DialogDescription>
          <button className="play-button" onClick={() => setPaused(false)}>
            <Play size={17} fill="currentColor" /> CONTINUAR <ArrowRight size={17} />
          </button>
          <button className="secondary-button" onClick={() => start(training)}>
            <RotateCcw size={17} /> Reiniciar partida
          </button>
          <button
            className="quiet-button"
            onClick={() => {
              setPaused(false);
              goHome();
            }}
          >
            <Home size={16} /> Voltar ao início
          </button>
        </DialogContent>
      </Dialog>
      <Dialog open={settings} onOpenChange={setSettings}>
        <DialogContent className="neon-dialog">
          <div className="modal-symbol">
            <Settings2 size={28} />
          </div>
          <DialogTitle data-slot="dialog-title">Do seu jeito.</DialogTitle>
          <DialogDescription data-slot="dialog-description">
            Ajuste os pequenos detalhes da sua experiência.
          </DialogDescription>
          <button
            className="setting-row"
            role="switch"
            aria-checked={sound}
            onClick={() => setSound((s) => !s)}
          >
            <Volume2 size={20} />
            <span>
              Efeitos sonoros<small>Sons suaves de encaixe e combo</small>
            </span>
            <i className={sound ? "toggle on" : "toggle"} />
          </button>
          <button
            className="setting-row"
            role="switch"
            aria-checked={haptics}
            onClick={() => setHaptics((s) => !s)}
          >
            <Vibrate size={20} />
            <span>
              Vibração<small>Feedback de toque, quando disponível</small>
            </span>
            <i className={haptics ? "toggle on" : "toggle"} />
          </button>
          <button
            className="setting-row"
            role="switch"
            aria-checked={dynamicScenes}
            onClick={() => setDynamicScenes((s) => !s)}
          >
            <Sun size={20} />
            <span>
              Cenários dinâmicos<small>Novo cenário e novo ângulo a cada rodada</small>
            </span>
            <i className={dynamicScenes ? "toggle on" : "toggle"} />
          </button>
          <div className="privacy-note">
            <ShieldCheck size={15} /> Seu recorde fica salvo neste dispositivo.
          </div>
          <button className="secondary-button" onClick={() => setSettings(false)}>
            Tudo pronto <Check size={16} />
          </button>
        </DialogContent>
      </Dialog>
      <Dialog open={help} onOpenChange={setHelp}>
        <DialogContent className="neon-dialog help-dialog">
          <div className="modal-symbol">
            <Sparkles size={28} />
          </div>
          <DialogTitle data-slot="dialog-title">Pequenas peças. Grandes ideias.</DialogTitle>
          <DialogDescription data-slot="dialog-description">
            Sem relógio. Sem pressa. Encontre o encaixe perfeito.
          </DialogDescription>
          <ol className="help-steps">
            <li>
              <b>01</b>
              <div>
                <strong>Arraste uma peça</strong>
                <p>
                  Leve uma das três peças ao tabuleiro. O brilho mostra o encaixe. Também pode tocar
                  na peça e depois na célula.
                </p>
              </div>
            </li>
            <li>
              <b>02</b>
              <div>
                <strong>Acenda uma linha inteira</strong>
                <p>Complete linhas em qualquer um dos três eixos hexagonais para liberar espaço.</p>
              </div>
            </li>
            <li>
              <b>03</b>
              <div>
                <strong>Entre no ritmo dos combos</strong>
                <p>
                  Cada hexágono encaixado vale 10 pontos. Linhas dão 20 por célula + 50 por linha.
                  Elimine em jogadas seguidas para multiplicar o bônus até ×5.
                </p>
              </div>
            </li>
          </ol>
          <p className="help-end">
            A cada fase o tabuleiro muda de formato, já começa com blocos travados e as peças ficam maiores. A partida termina quando nenhuma peça cabe.
          </p>
          <button className="play-button" onClick={() => setHelp(false)}>
            ENTENDI <ArrowRight size={18} />
          </button>
        </DialogContent>
      </Dialog>
      <Dialog
        open={screen === "over"}
        onOpenChange={(open) => {
          if (!open) goHome();
        }}
      >
        <DialogContent className={`neon-dialog end-dialog ${newBest ? "new-record" : ""}`}>
          <div className="modal-symbol trophy">
            <Crown size={42} />
          </div>
          <span className="eyebrow">
            {newBest ? "VOCÊ SUPEROU SEUS LIMITES" : "CADA PARTIDA, UMA NOVA POSSIBILIDADE"}
          </span>
          <DialogTitle data-slot="dialog-title">
            {newBest ? "Novo recorde!" : "Seu universo brilhou."}
          </DialogTitle>
          <DialogDescription data-slot="dialog-description">
            {newBest
              ? "Uma nova marca para chamar de sua."
              : "Não há mais encaixes. Que tal uma nova combinação?"}
          </DialogDescription>
          <div className="final-score">
            {format(score)}
            <span>PONTOS</span>
          </div>
          <div className="end-record">
            <Crown size={16} /> Melhor pontuação <strong>{format(best)}</strong>
          </div>
          <button className="play-button" onClick={() => start()}>
            <RotateCcw size={18} /> JOGAR NOVAMENTE <ArrowRight size={18} />
          </button>
          <button className="quiet-button" onClick={goHome}>
            <Home size={16} /> Voltar ao início
          </button>
        </DialogContent>
      </Dialog>
      <Dialog open={tutorialInvite} onOpenChange={setTutorialInvite}>
        <DialogContent className="neon-dialog">
          <div className="modal-symbol">
            <Hand size={30} />
          </div>
          <DialogTitle>Quer aprender jogando?</DialogTitle>
          <DialogDescription>
            Uma rodada curtinha, com dicas e uma mão mostrando o encaixe. Sem aposta e sem alterar
            seu recorde.
          </DialogDescription>
          <button className="play-button" onClick={() => start(true)}>
            FAZER TUTORIAL <ArrowRight size={18} />
          </button>
          <button className="quiet-button" onClick={() => setTutorialInvite(false)}>
            Agora não
          </button>
        </DialogContent>
      </Dialog>
      <Dialog
        open={tutorialDone}
        onOpenChange={(open) => {
          if (!open) {
            setTutorialDone(false);
            goHome();
            setTraining(false);
          }
        }}
      >
        <DialogContent className="neon-dialog">
          <div className="modal-symbol">
            <Check size={30} />
          </div>
          <DialogTitle>Você já sabe o básico!</DialogTitle>
          <DialogDescription>
            Você encaixou três peças e completou uma linha. Linhas completas liberam espaço e dão
            pontos; acertos seguidos geram combos.
          </DialogDescription>
          <button
            className="play-button"
            onClick={() => {
              setTutorialDone(false);
              setTraining(false);
              goHome();
            }}
          >
            VOLTAR AO INÍCIO <ArrowRight size={18} />
          </button>
        </DialogContent>
      </Dialog>
      {demo && (
        <div
          className="tutorial-hand"
          aria-hidden="true"
          onAnimationEnd={() => setDemo(null)}
          style={
            {
              "--start-x": `${demo.startX - 24}px`,
              "--start-y": `${demo.startY - 24}px`,
              "--end-x": `${demo.endX - 24}px`,
              "--end-y": `${demo.endY - 24}px`,
            } as CSSProperties
          }
        >
          <PieceArt piece={{ id: -1, color: "cyan", cells: [{ q: 0, r: 0 }] }} angle={angle} />
          <Hand size={36} />
        </div>
      )}
    </main>
  );
}
