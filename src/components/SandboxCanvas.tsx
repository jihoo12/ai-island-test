import React, { useEffect, useRef, useState } from 'react';
import type {
  CameraPreset,
  IslandWorldState,
  ProjectedLabel,
  ResidentName,
  SelectedTarget,
  TimeOfDay,
} from '../types/sandbox';
import { IslandSceneManager } from '../three/IslandSceneManager';

interface SandboxCanvasProps {
  world: IslandWorldState;
  timeOfDay: TimeOfDay;
  cameraPreset: CameraPreset;
  followResident: ResidentName;
  cameraTrigger: number;
  selectedTarget: SelectedTarget | null;
  showLabels: boolean;
  onTileClick: (x: number, y: number) => void;
  onResidentClick: (name: ResidentName, x: number, y: number) => void;
  onTileHover: (coords: { x: number; y: number } | null) => void;
}

export const SandboxCanvas: React.FC<SandboxCanvasProps> = ({
  world,
  timeOfDay,
  cameraPreset,
  followResident,
  cameraTrigger,
  selectedTarget,
  showLabels,
  onTileClick,
  onResidentClick,
  onTileHover,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const managerRef = useRef<IslandSceneManager | null>(null);
  const [labels, setLabels] = useState<ProjectedLabel[]>([]);
  const [contextLost, setContextLost] = useState(false);

  // Store callbacks in refs so React UI updates never tear down WebGL
  const callbacksRef = useRef({
    onTileClick,
    onResidentClick,
    onTileHover,
  });
  callbacksRef.current = { onTileClick, onResidentClick, onTileHover };

  const initialWorldRef = useRef(world);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const manager = new IslandSceneManager(container, {
      onTileClick: (x, y) => callbacksRef.current.onTileClick(x, y),
      onResidentClick: (name, x, y) => callbacksRef.current.onResidentClick(name, x, y),
      onTileHover: (coords) => callbacksRef.current.onTileHover(coords),
      onProjectedLabels: (nextLabels) => setLabels(nextLabels),
      onContextLost: (lost) => setContextLost(lost),
    });

    managerRef.current = manager;
    manager.syncWorld(initialWorldRef.current);

    return () => {
      manager.dispose();
      managerRef.current = null;
    };
  }, []);

  useEffect(() => {
    managerRef.current?.syncWorld(world);
  }, [world]);

  useEffect(() => {
    managerRef.current?.setTimeOfDay(timeOfDay);
  }, [timeOfDay]);

  useEffect(() => {
    managerRef.current?.setSelectedTarget(selectedTarget);
  }, [selectedTarget]);

  useEffect(() => {
    if (cameraTrigger > 0) {
      managerRef.current?.setCameraPreset(cameraPreset, followResident);
    }
  }, [cameraPreset, followResident, cameraTrigger]);

  return (
    <div className="relative w-full h-full overflow-hidden select-none">
      {/* Dedicated empty mount node for WebGLRenderer */}
      <div ref={mountRef} className="w-full h-full" />

      {/* Semantic DOM layer for floating resident tags & speech bubbles (no backdrop-filter over WebGL) */}
      {showLabels && !contextLost && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden z-10">
          {labels.map((label) => {
            if (!label.visible) return null;
            return (
              <div
                key={label.id}
                style={{
                  transform: `translate3d(${Math.round(label.x)}px, ${Math.round(label.y)}px, 0) translate(-50%, -100%)`,
                }}
                className="absolute left-0 top-0 transition-opacity duration-150"
              >
                {label.kind === 'speech' && label.body ? (
                  <div className="max-w-[248px] rounded-xl bg-[#faf8ef] text-[#1c2621] px-3 py-1.5 shadow-lg border border-[#2c3b34]/20">
                    <div className="flex items-center gap-1 text-[11px] font-semibold tracking-tight mb-0.5">
                      <span style={{ color: label.accent || '#214c3d' }}>{label.title}</span>
                      {label.recipient && (
                        <span className="text-[#5d7067] font-medium">→ {label.recipient}</span>
                      )}
                    </div>
                    <p className="text-xs leading-snug font-medium break-keep">{label.body}</p>
                  </div>
                ) : (
                  <div className="rounded-md bg-[#121a18]/90 text-[#e8f0ec] px-2.5 py-0.5 border border-white/12 shadow-sm flex items-center gap-1.5 whitespace-nowrap">
                    <span
                      className="inline-block w-1.5 h-1.5 rounded-xs shrink-0"
                      style={{ backgroundColor: label.accent || '#63e2b7' }}
                    />
                    <span className="text-[11px] font-semibold tracking-tight">{label.title}</span>
                    {label.subtitle && (
                      <>
                        <span className="text-[10px] text-[#7f968b]">·</span>
                        <span className="text-[10px] text-[#a9bfb4] font-normal">{label.subtitle}</span>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Graceful fallback if WebGL context is lost */}
      {contextLost && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#121a18]/95 text-[#e8f0ec] p-6">
          <div className="max-w-sm text-center space-y-2">
            <h2 className="font-display text-lg font-semibold">3D 렌더링 컨텍스트가 일시 중단되었습니다</h2>
            <p className="text-sm text-[#9eb0a7]">
              브라우저 그래픽 컨텍스트가 복구되면 작은 섬 3D 화면이 자동으로 다시 열립니다.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
