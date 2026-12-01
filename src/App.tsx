import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import type {
  AppViewMode,
  BuildTool,
  CameraPreset,
  IslandWorldState,
  ResidentName,
  SelectedTarget,
  TimeOfDay,
} from './types/sandbox';
import {
  applyUserToolOnTile,
  commandResidentSay,
  createInitialWorld,
  giftMaterialsToResident,
  stepAutonomousWorld,
  updateSignText,
} from './sim/sandboxEngine';
import { SandboxCanvas } from './components/SandboxCanvas';
import { ControlDock } from './components/ControlDock';
import { StormModeView } from './components/StormModeView';
import { sandboxAudio } from './utils/audio';

const STORAGE_KEY = 'little-island-3d-sandbox-v1';

function loadSavedWorld(): IslandWorldState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as IslandWorldState;
      if (
        parsed &&
        typeof parsed.seed === 'number' &&
        Array.isArray(parsed.board) &&
        Array.isArray(parsed.actors) &&
        (parsed.size === 5 || parsed.size === 7)
      ) {
        return parsed;
      }
    }
  } catch {
    // ignore storage errors
  }
  return createInitialWorld(42, 5);
}

export default function App() {
  const [viewMode, setViewMode] = useState<AppViewMode>('sandbox3d');
  const [world, setWorld] = useState<IslandWorldState>(() => loadSavedWorld());
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [speed, setSpeed] = useState<number>(1);
  const [activeTool, setActiveTool] = useState<BuildTool>('inspect');
  const [customSignText, setCustomSignText] = useState<string>('평온한 작은 섬');
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('day');
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('overview');
  const [followResident, setFollowResident] = useState<ResidentName>('Nori');
  const [cameraTrigger, setCameraTrigger] = useState<number>(0);
  const [audioEnabled, setAudioEnabled] = useState<boolean>(false);
  const [showLabels, setShowLabels] = useState<boolean>(true);
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [hoveredTile, setHoveredTile] = useState<{ x: number; y: number } | null>(null);
  const [selectedTarget, setSelectedTarget] = useState<SelectedTarget | null>(null);

  // Persist custom 3D sandbox world to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(world));
    } catch {
      // ignore quota errors
    }
  }, [world]);

  // Autonomous resident simulation interval
  useEffect(() => {
    if (viewMode !== 'sandbox3d' || !isPlaying) return;
    const intervalMs = Math.round(1700 / speed);
    const id = window.setInterval(() => {
      setWorld((prev) => {
        const { next, sound } = stepAutonomousWorld(prev);
        sandboxAudio.play(sound);
        return next;
      });
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [viewMode, isPlaying, speed]);

  // Keyboard shortcuts (H: toggle HUD, Space: play/pause, Escape: inspect mode)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((c) => !c);
      } else if (e.key === ' ' && viewMode === 'sandbox3d') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (e.key === 'Escape') {
        setActiveTool('inspect');
        setSelectedTarget(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [viewMode]);

  const handleStepOnce = useCallback(() => {
    setWorld((prev) => {
      const { next, sound } = stepAutonomousWorld(prev);
      sandboxAudio.play(sound);
      return next;
    });
  }, []);

  const handleNewIsland = useCallback((seed: number, size: number) => {
    setWorld(createInitialWorld(seed, size));
    setSelectedTarget(null);
    setCameraPreset('overview');
    setCameraTrigger((t) => t + 1);
  }, []);

  const handleRandomNewIsland = useCallback(() => {
    const nextSeed = Math.floor(Math.random() * 9000) + 100;
    handleNewIsland(nextSeed, world.size);
  }, [handleNewIsland, world.size]);

  const handleTileClick = useCallback(
    (x: number, y: number) => {
      if (activeTool === 'inspect') {
        setSelectedTarget({ kind: 'tile', x, y });
        return;
      }
      setWorld((prev) => {
        const { next, changed, sound } = applyUserToolOnTile(prev, x, y, activeTool, customSignText);
        if (changed) {
          sandboxAudio.play(sound);
        }
        return next;
      });
      setSelectedTarget({ kind: 'tile', x, y });
    },
    [activeTool, customSignText],
  );

  const handleResidentClick = useCallback(
    (name: ResidentName, x: number, y: number) => {
      if (activeTool !== 'inspect') {
        handleTileClick(x, y);
        return;
      }
      setSelectedTarget({ kind: 'resident', x, y, residentName: name });
      sandboxAudio.play('say');
    },
    [activeTool, handleTileClick],
  );

  const handleSelectCamera = useCallback((preset: CameraPreset, resident?: ResidentName) => {
    setCameraPreset(preset);
    if (resident) {
      setFollowResident(resident);
    }
    setCameraTrigger((t) => t + 1);
  }, []);

  const handleToggleAudio = useCallback(() => {
    setAudioEnabled((prev) => {
      const next = !prev;
      sandboxAudio.setEnabled(next);
      if (next) sandboxAudio.play('say');
      return next;
    });
  }, []);

  const handleUpdateSign = useCallback((x: number, y: number, text: string) => {
    setWorld((prev) => updateSignText(prev, x, y, text));
    sandboxAudio.play('build');
  }, []);

  const handleResidentSay = useCallback((name: ResidentName, text: string) => {
    setWorld((prev) => commandResidentSay(prev, name, text));
    sandboxAudio.play('say');
  }, []);

  const handleGiftResident = useCallback((name: ResidentName) => {
    setWorld((prev) => giftMaterialsToResident(prev, name));
    sandboxAudio.play('take');
  }, []);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0e1514]">
      {/* Minimal 3-zone Top Bar floating cleanly over viewport (no backdrop-blur over WebGL) */}
      <header className="fixed top-0 left-0 right-0 z-30 flex items-center justify-between gap-8 px-5 sm:px-7 py-3.5 pointer-events-none">
        {/* Zone 1: Single text brand wordmark */}
        <span className="pointer-events-auto font-display text-base sm:text-lg font-bold tracking-tight text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.65)] whitespace-nowrap shrink-0">
          작은 섬 3D
        </span>

        {/* Zone 2: Concise single-line navigation links */}
        <nav className="pointer-events-auto flex items-center gap-6 rounded-xl bg-[#121a18]/90 border border-white/10 px-4 py-1.5 text-xs sm:text-sm font-medium">
          <button
            type="button"
            onClick={() => setViewMode('sandbox3d')}
            className={`transition-colors whitespace-nowrap shrink-0 ${
              viewMode === 'sandbox3d'
                ? 'text-white underline decoration-[#63e2b7] decoration-2 underline-offset-4'
                : 'text-[#a2b6ac] hover:text-white'
            }`}
          >
            3D 자유 모드
          </button>
          <button
            type="button"
            onClick={() => setViewMode('storm')}
            className={`transition-colors whitespace-nowrap shrink-0 ${
              viewMode === 'storm'
                ? 'text-white underline decoration-[#76ccb5] decoration-2 underline-offset-4'
                : 'text-[#a2b6ac] hover:text-white'
            }`}
          >
            폭풍 전의 섬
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

      {/* Main Content Area: 100% Unobstructed 3D Sandbox OR Storm Island */}
      {viewMode === 'sandbox3d' ? (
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
            onTogglePlay={() => setIsPlaying((p) => !p)}
            onStepOnce={handleStepOnce}
            onChangeSpeed={setSpeed}
            onNewIsland={handleNewIsland}
            onSelectTool={setActiveTool}
            onChangeCustomSignText={setCustomSignText}
            onChangeTimeOfDay={setTimeOfDay}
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
      ) : (
        <main className="w-full h-full">
          <StormModeView />
        </main>
      )}
    </div>
  );
}
