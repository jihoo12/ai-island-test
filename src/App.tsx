import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MessageCircle, PartyPopper, RefreshCw } from 'lucide-react';
import type { AiBuildPace, AutonomyLevel, BuildTool, CameraPreset, IslandWorldState, ResidentName, SelectedTarget, TimeOfDay } from './types/sandbox';
import type { AiRuntimeStatus, AiSettings, AiTrace } from './types/ai';
import { applyUserToolOnTile, createInitialWorld, giftMaterialsToResident, RESIDENT_NAMES, updateSignText } from './sim/sandboxEngine';
import { ResidentAgentRunner } from './ai/residentAgent';
import { DEFAULT_OLLAMA_ENDPOINT, DEFAULT_OLLAMA_MODEL } from './ai/ollamaClient';
import { LEGACY_WORLD_STORAGE_KEY, restoreSavedWorld, WORLD_STORAGE_KEY } from './ai/worldStorage';
import { SandboxCanvas } from './components/SandboxCanvas';
import { ControlDock } from './components/ControlDock';
import { sandboxAudio } from './utils/audio';

const SETTINGS_STORAGE_KEY = 'little-island-ollama-settings-v1';

function loadSavedWorld(): IslandWorldState {
  try {
    const raw = localStorage.getItem(WORLD_STORAGE_KEY);
    const legacy = raw ? null : localStorage.getItem(LEGACY_WORLD_STORAGE_KEY);
    const restored = restoreSavedWorld(raw ?? legacy ?? '', !raw);
    if (restored) return restored;
  } catch { /* Storage is optional; inference never depends on it. */ }
  return createInitialWorld(42, 16);
}

function loadAiSettings(): AiSettings {
  const defaults = { model: DEFAULT_OLLAMA_MODEL, endpoint: DEFAULT_OLLAMA_ENDPOINT, timeoutMs: 60_000 };
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_STORAGE_KEY) ?? 'null') as AiSettings | null;
    if (saved && typeof saved.model === 'string' && saved.model.trim() &&
      typeof saved.endpoint === 'string' && saved.endpoint.trim() &&
      Number.isFinite(saved.timeoutMs) && saved.timeoutMs >= 5000 && saved.timeoutMs <= 180_000) {
      return { ...saved, selectionMode: saved.selectionMode === 'two-stage' ? 'two-stage' : 'flat' };
    }
  } catch { /* Use local defaults. */ }
  return defaults;
}

interface QueuedRequest { resident: ResidentName; instruction?: string; conversation?: { id: number; topic: string } }

export default function App() {
  const [world, setWorld] = useState<IslandWorldState>(loadSavedWorld);
  const worldRef = useRef(world);
  const [isPlaying, setIsPlaying] = useState(false);
  const playingRef = useRef(false);
  const [speed, setSpeed] = useState(1);
  const [autonomy, setAutonomy] = useState<AutonomyLevel>('free');
  const [aiBuildPace, setAiBuildPace] = useState<AiBuildPace>('relaxed');
  const [aiSettings, setAiSettings] = useState<AiSettings>(loadAiSettings);
  const [aiStatus, setAiStatus] = useState<AiRuntimeStatus>({ phase: 'stopped', completed: 0 });
  const [aiTraces, setAiTraces] = useState<AiTrace[]>([]);
  const [activeTool, setActiveTool] = useState<BuildTool>('inspect');
  const [customSignText, setCustomSignText] = useState('평온한 작은 섬');
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('day');
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('overview');
  const [followResident, setFollowResident] = useState<ResidentName>('Nori');
  const [cameraTrigger, setCameraTrigger] = useState(0);
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [showLabels, setShowLabels] = useState(true);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [hoveredTile, setHoveredTile] = useState<{ x: number; y: number } | null>(null);
  const [selectedTarget, setSelectedTarget] = useState<SelectedTarget | null>(null);
  const controls = useRef({ speed, autonomy, aiBuildPace, aiSettings, timeOfDay });
  controls.current = { speed, autonomy, aiBuildPace, aiSettings, timeOfDay };
  const queue = useRef<QueuedRequest[]>([]);
  const [queuedRequestCount, setQueuedRequestCount] = useState(0);
  const updateQueue = useCallback((requests: QueuedRequest[]) => {
    queue.current = requests;
    setQueuedRequestCount(requests.length);
  }, []);
  const nextResident = useRef(0);
  const nextAt = useRef(0);

  // All writes update the synchronous ref first so an arriving response sees current state.
  const commitWorld = useCallback((next: IslandWorldState) => {
    worldRef.current = next;
    setWorld(next);
  }, []);
  const [runner] = useState(() => new ResidentAgentRunner({
    getWorld: () => worldRef.current,
    setWorld: commitWorld,
    onTrace: (trace) => setAiTraces((previous) => {
      const exists = previous.some((entry) => entry.id === trace.id);
      return (exists ? previous.map((entry) => entry.id === trace.id ? trace : entry) : [...previous, trace]).slice(-100);
    }),
    onStatus: setAiStatus,
    onSound: (sound) => sandboxAudio.play(sound),
  }));

  const stop = useCallback(() => {
    playingRef.current = false;
    setIsPlaying(false);
    updateQueue([]);
    runner.cancel();
  }, [runner, updateQueue]);

  const handleTogglePlay = useCallback(() => {
    if (playingRef.current || runner.busy || queue.current.length > 0) { stop(); return; }
    playingRef.current = true;
    setIsPlaying(true);
    nextAt.current = 0;
  }, [runner, stop]);

  useEffect(() => {
    try { localStorage.setItem(WORLD_STORAGE_KEY, JSON.stringify(world)); } catch { /* Ignore quota errors. */ }
  }, [world]);
  useEffect(() => {
    try { localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(aiSettings)); } catch { /* Optional. */ }
  }, [aiSettings]);

  useEffect(() => {
    let disposed = false;
    const pump = async () => {
      if (disposed || runner.busy || Date.now() < nextAt.current) return;
      const task = queue.current.shift() ?? (playingRef.current
        ? { resident: RESIDENT_NAMES[nextResident.current++ % RESIDENT_NAMES.length] }
        : undefined);
      if (!task) return;
      setQueuedRequestCount(queue.current.length);
      const current = controls.current;
      const outcome = await runner.run(task.resident, current.aiSettings, {
        aiBuildPace: current.aiBuildPace, speed: current.speed,
        timeOfDay: current.timeOfDay, instruction: task.instruction, conversation: task.conversation,
      });
      if (disposed || outcome === 'cancelled') return;
      if (outcome === 'error' || outcome === 'blocked') {
        // Transport failure or repeated rejected turns stop the swarm until the user restarts it.
        playingRef.current = false;
        setIsPlaying(false);
        updateQueue([]);
        return;
      }
      const pace = controls.current;
      const delay = pace.autonomy === 'calm' ? 5000 : pace.autonomy === 'lively' ? 1500 : 3000;
      nextAt.current = Date.now() + Math.max(500, delay / pace.speed);
    };
    const timer = window.setInterval(() => { void pump(); }, 200);
    return () => {
      disposed = true;
      window.clearInterval(timer);
      runner.cancel('화면을 닫아 진행 중인 요청을 취소했습니다.');
    };
  }, [runner, updateQueue]);

  const invalidate = useCallback((reason: string) => {
    updateQueue([]);
    runner.cancel(reason);
    nextAt.current = 0;
  }, [runner, updateQueue]);

  const recordInstruction = useCallback((description: string) => {
    const current = worldRef.current;
    commitWorld({ ...current, logs: [...current.logs.slice(-139), {
      id: (current.logs.at(-1)?.id ?? 0) + 1, step: current.step,
      agent: '자유 건축', kind: 'user', source: 'user', description,
    }] });
  }, [commitWorld]);

  const handleStepOnce = useCallback(() => {
    if (runner.busy) return;
    updateQueue([...queue.current, { resident: RESIDENT_NAMES[nextResident.current++ % RESIDENT_NAMES.length] }]);
    nextAt.current = 0;
  }, [runner, updateQueue]);

  const handleStartConversation = useCallback((topic?: string) => {
    invalidate('새 대화 요청으로 이전 추론을 취소했습니다.');
    const subject = topic?.trim().slice(0, 80) || '이 섬에서 지금 하고 싶은 일';
    recordInstruction(`주민들에게 대화 요청: ${subject}`);
    // Schedule speakers only. Every turn reads the shared transcript of this conversation id.
    const conversation = {
      id: Math.max(0, ...worldRef.current.speechHistory.map((m) => m.conversationId)) + 1,
      topic: subject,
    };
    updateQueue(Array.from({ length: 2 }, () => RESIDENT_NAMES.map((resident) => ({ resident, conversation }))).flat());
  }, [invalidate, recordInstruction, updateQueue]);

  const handleTriggerFestival = useCallback(() => {
    handleStartConversation('함께 축제를 열고 싶어요. 어디서 무엇을 할지 이야기해 주세요.');
  }, [handleStartConversation]);

  const handleNewIsland = useCallback((seed: number, size: number) => {
    stop();
    runner.reset();
    commitWorld(createInitialWorld(seed, size));
    nextResident.current = 0;
    setSelectedTarget(null);
    setCameraPreset('overview');
    setCameraTrigger((value) => value + 1);
  }, [commitWorld, runner, stop]);

  const handleRandomNewIsland = useCallback(() => {
    handleNewIsland(Math.floor(Math.random() * 9000) + 100, worldRef.current.size);
  }, [handleNewIsland]);

  const handleTileClick = useCallback((x: number, y: number) => {
    if (activeTool === 'inspect') { setSelectedTarget({ kind: 'tile', x, y }); return; }
    invalidate('사용자가 지형을 수정하여 이전 관찰을 취소했습니다.');
    const result = applyUserToolOnTile(worldRef.current, x, y, activeTool, customSignText);
    if (result.changed) { commitWorld(result.next); sandboxAudio.play(result.sound); }
    setSelectedTarget({ kind: 'tile', x, y });
  }, [activeTool, customSignText, commitWorld, invalidate]);

  const handleResidentClick = useCallback((name: ResidentName, x: number, y: number) => {
    if (activeTool !== 'inspect') { handleTileClick(x, y); return; }
    setSelectedTarget({ kind: 'resident', x, y, residentName: name });
  }, [activeTool, handleTileClick]);

  const handleSelectCamera = useCallback((preset: CameraPreset, resident?: ResidentName) => {
    setCameraPreset(preset);
    if (resident) setFollowResident(resident);
    setCameraTrigger((value) => value + 1);
  }, []);

  const handleToggleAudio = useCallback(() => {
    setAudioEnabled((previous) => { sandboxAudio.setEnabled(!previous); return !previous; });
  }, []);

  const handleUpdateSign = useCallback((x: number, y: number, text: string) => {
    invalidate('사용자가 표지판을 수정했습니다.');
    commitWorld(updateSignText(worldRef.current, x, y, text));
    sandboxAudio.play('build');
  }, [commitWorld, invalidate]);

  const handleResidentSay = useCallback((name: ResidentName, text: string) => {
    const instruction = text.trim().slice(0, 160);
    if (!instruction) return;
    invalidate('주민에게 새 요청을 전달했습니다.');
    recordInstruction(`${name}에게 요청: ${instruction}`);
    updateQueue([{ resident: name, instruction }]);
  }, [invalidate, recordInstruction, updateQueue]);

  const handleGiftResident = useCallback((name: ResidentName) => {
    invalidate('사용자가 재료를 선물했습니다.');
    commitWorld(giftMaterialsToResident(worldRef.current, name));
    sandboxAudio.play('take');
  }, [commitWorld, invalidate]);

  const handleChangeAiSettings = useCallback((settings: AiSettings) => {
    stop();
    setAiSettings(settings);
  }, [stop]);

  const handleChangeBuildPace = useCallback((pace: AiBuildPace) => {
    invalidate('건축 제한이 변경되어 이전 요청을 취소했습니다.');
    setAiBuildPace(pace);
  }, [invalidate]);

  const handleChangeTimeOfDay = useCallback((time: TimeOfDay) => {
    invalidate('세계의 시간대가 변경되었습니다.');
    setTimeOfDay(time);
  }, [invalidate]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)) return;
      if (event.key.toLowerCase() === 'h') setDockCollapsed((value) => !value);
      else if (event.key === ' ') { event.preventDefault(); handleTogglePlay(); }
      else if (event.key === 'Escape') { setActiveTool('inspect'); setSelectedTarget(null); }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleTogglePlay]);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0e1514]">
      {/* Minimal 3-zone Top Bar floating cleanly over viewport (no backdrop-blur over WebGL) */}
      <header className="fixed top-0 left-0 right-0 z-30 flex items-center justify-between gap-8 px-5 sm:px-7 py-3.5 pointer-events-none">
        {/* Zone 1: Single text brand wordmark */}
        <span className="pointer-events-auto font-display text-base sm:text-lg font-bold tracking-tight text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.65)] whitespace-nowrap shrink-0">
          작은 섬 3D
        </span>

        {/* Zone 2: Concise single-line live world triggers */}
        <nav className="pointer-events-auto flex items-center gap-5 rounded-xl bg-[#121a18]/92 border border-white/10 px-4 py-1.5 text-xs sm:text-sm font-medium">
          <button
            type="button"
            onClick={() => handleStartConversation()}
            className="inline-flex items-center gap-1.5 text-[#d7e8e0] hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            <MessageCircle className="w-3.5 h-3.5 text-[#6be0b6]" />
            <span>AI 대화 시작</span>
          </button>
          <button
            type="button"
            onClick={handleTriggerFestival}
            className="inline-flex items-center gap-1.5 text-[#d7e8e0] hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            <PartyPopper className="w-3.5 h-3.5 text-[#f4c977]" />
            <span>축제 제안</span>
          </button>
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="pointer-events-auto shrink-0">
          <button
            type="button"
            onClick={handleRandomNewIsland}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1f5946] hover:bg-[#287058] border border-white/12 px-3.5 py-2 text-xs font-semibold text-white shadow-md transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>새 섬 열기</span>
          </button>
        </div>
      </header>

      {/* Main Content Area: 100% Unobstructed Three.js 3D Open-World Sandbox */}
      <main className="w-full h-full">
        <SandboxCanvas
          world={world}
          timeOfDay={timeOfDay}
          cameraPreset={cameraPreset}
          followResident={followResident}
          cameraTrigger={cameraTrigger}
          selectedTarget={selectedTarget}
          showLabels={showLabels}
          onTileClick={handleTileClick}
          onResidentClick={handleResidentClick}
          onTileHover={setHoveredTile}
        />
        <ControlDock
          world={world}
          isPlaying={isPlaying}
          speed={speed}
          autonomy={autonomy}
          aiBuildPace={aiBuildPace}
          activeTool={activeTool}
          customSignText={customSignText}
          timeOfDay={timeOfDay}
          cameraPreset={cameraPreset}
          followResident={followResident}
          audioEnabled={audioEnabled}
          showLabels={showLabels}
          collapsed={dockCollapsed}
          hoveredTile={hoveredTile}
          selectedTarget={selectedTarget}
          queuedRequestCount={queuedRequestCount}
          aiSettings={aiSettings}
          aiStatus={aiStatus}
          aiTraces={aiTraces}
          onChangeAiSettings={handleChangeAiSettings}
          onTogglePlay={handleTogglePlay}
          onStepOnce={handleStepOnce}
          onChangeSpeed={setSpeed}
          onChangeAutonomy={setAutonomy}
          onChangeAiBuildPace={handleChangeBuildPace}
          onTriggerFestival={handleTriggerFestival}
          onStartConversation={handleStartConversation}
          onNewIsland={handleNewIsland}
          onSelectTool={setActiveTool}
          onChangeCustomSignText={setCustomSignText}
          onChangeTimeOfDay={handleChangeTimeOfDay}
          onSelectCamera={handleSelectCamera}
          onToggleAudio={handleToggleAudio}
          onToggleLabels={() => setShowLabels((v) => !v)}
          onToggleCollapsed={() => setDockCollapsed((c) => !c)}
          onUpdateSign={handleUpdateSign}
          onResidentSay={handleResidentSay}
          onGiftResident={handleGiftResident}
          onClearSelection={() => setSelectedTarget(null)}
        />
      </main>
    </div>
  );
}
