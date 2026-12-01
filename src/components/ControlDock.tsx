import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Play,
  Pause,
  SkipForward,
  Hammer,
  Eye,
  Sun,
  Sunset,
  Moon,
  Sunrise,
  ScrollText,
  Volume2,
  VolumeX,
  Eraser,
  MousePointerClick,
  Flame,
  Trees,
  Home,
  Lamp,
  Signpost,
  Armchair,
  Footprints,
  Box,
  Sparkles,
  Camera,
  Send,
  Gift,
  MessageCircle,
  Flower2,
  Mountain,
  Droplets,
  PartyPopper,
  Wand2,
  Cuboid,
  Boxes,
  Lightbulb,
  Cpu,
  LoaderCircle,
  CircleAlert,
} from 'lucide-react';
import type { AiRuntimeStatus, AiSettings, AiTrace } from '../types/ai';
import { AiPanel } from './AiPanel';
import type {
  AiBuildPace,
  AutonomyLevel,
  BuildTool,
  CameraPreset,
  IslandWorldState,
  ResidentName,
  SelectedTarget,
  TimeOfDay,
} from '../types/sandbox';
import {
  ACTIVITY_LABELS,
  BIOME_LABELS,
  getPostedSigns,
  MATERIAL_LABELS,
  RESIDENT_META,
  STRUCTURE_LABELS,
  VOXEL_BLOCK_LABELS,
  WORLD_SIZES,
} from '../sim/sandboxEngine';

type DockTab = 'observe' | 'chat' | 'build' | 'world' | 'log' | 'ai';

interface ControlDockProps {
  world: IslandWorldState;
  isPlaying: boolean;
  speed: number;
  autonomy: AutonomyLevel;
  aiBuildPace: AiBuildPace;
  activeTool: BuildTool;
  customSignText: string;
  timeOfDay: TimeOfDay;
  cameraPreset: CameraPreset;
  followResident: ResidentName;
  audioEnabled: boolean;
  showLabels: boolean;
  collapsed: boolean;
  hoveredTile: { x: number; y: number } | null;
  selectedTarget: SelectedTarget | null;
  aiSettings: AiSettings;
  aiStatus: AiRuntimeStatus;
  aiTraces: AiTrace[];
  queuedRequestCount: number;
  onChangeAiSettings: (settings: AiSettings) => void;
  onTogglePlay: () => void;
  onStepOnce: () => void;
  onChangeSpeed: (speed: number) => void;
  onChangeAutonomy: (level: AutonomyLevel) => void;
  onChangeAiBuildPace: (pace: AiBuildPace) => void;
  onTriggerFestival: () => void;
  onStartConversation: (topic?: string) => void;
  onNewIsland: (seed: number, size: number) => void;
  onSelectTool: (tool: BuildTool) => void;
  onChangeCustomSignText: (text: string) => void;
  onChangeTimeOfDay: (tod: TimeOfDay) => void;
  onSelectCamera: (preset: CameraPreset, resident?: ResidentName) => void;
  onToggleAudio: () => void;
  onToggleLabels: () => void;
  onToggleCollapsed: () => void;
  onUpdateSign: (x: number, y: number, text: string) => void;
  onResidentSay: (name: ResidentName, text: string) => void;
  onGiftResident: (name: ResidentName) => void;
  onClearSelection: () => void;
}

const BUILD_TOOLS: Array<{
  id: BuildTool;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'inspect', label: '탐색', icon: MousePointerClick },
  { id: 'block_oak', label: '참나무 블록', icon: Cuboid },
  { id: 'block_cobble', label: '조약돌 블록', icon: Boxes },
  { id: 'block_moss', label: '이끼 블록', icon: Cuboid },
  { id: 'block_brick', label: '벽돌 블록', icon: Boxes },
  { id: 'block_glow', label: '발광석 블록', icon: Lightbulb },
  { id: 'path', label: '돌길', icon: Footprints },
  { id: 'bench', label: '벤치', icon: Armchair },
  { id: 'sign', label: '표지판', icon: Signpost },
  { id: 'campfire', label: '모닥불', icon: Flame },
  { id: 'lantern', label: '랜턴', icon: Lamp },
  { id: 'tree', label: '소나무', icon: Trees },
  { id: 'shelter', label: '쉼터', icon: Home },
  { id: 'flowerbed', label: '꽃밭', icon: Flower2 },
  { id: 'cairn', label: '돌탑', icon: Mountain },
  { id: 'well', label: '우물', icon: Droplets },
  { id: 'wood', label: '나무', icon: Box },
  { id: 'stone', label: '돌', icon: Sparkles },
  { id: 'erase', label: '철거', icon: Eraser },
];

const TIME_OPTIONS: Array<{
  id: TimeOfDay;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'morning', label: '아침', icon: Sunrise },
  { id: 'day', label: '한낮', icon: Sun },
  { id: 'sunset', label: '노을', icon: Sunset },
  { id: 'night', label: '밤', icon: Moon },
];

const AUTONOMY_OPTIONS: Array<{ id: AutonomyLevel; label: string }> = [
  { id: 'calm', label: '차분' },
  { id: 'free', label: '자유' },
  { id: 'lively', label: '활발' },
];

const BUILD_PACE_OPTIONS: Array<{ id: AiBuildPace; label: string; title: string }> = [
  { id: 'off', label: '끔', title: 'AI 자동 건축을 끄고 탐험·대화만 진행합니다' },
  { id: 'relaxed', label: '여유', title: '충분한 간격과 여백을 두고 천천히 꾸밉니다' },
  { id: 'active', label: '활발', title: '여백을 지키며 조금 더 자주 마을을 키웁니다' },
];

const QUICK_TOPICS = ['블록 건축 대결', '새 건축 아이디어', '바다와 낚시', '오늘 기분'];

export const ControlDock: React.FC<ControlDockProps> = ({
  world,
  isPlaying,
  speed,
  autonomy,
  aiBuildPace,
  activeTool,
  customSignText,
  timeOfDay,
  cameraPreset,
  followResident,
  audioEnabled,
  showLabels,
  collapsed,
  hoveredTile,
  selectedTarget,
  aiSettings,
  aiStatus,
  aiTraces,
  queuedRequestCount,
  onChangeAiSettings,
  onTogglePlay,
  onStepOnce,
  onChangeSpeed,
  onChangeAutonomy,
  onChangeAiBuildPace,
  onTriggerFestival,
  onStartConversation,
  onNewIsland,
  onSelectTool,
  onChangeCustomSignText,
  onChangeTimeOfDay,
  onSelectCamera,
  onToggleAudio,
  onToggleLabels,
  onToggleCollapsed,
  onUpdateSign,
  onResidentSay,
  onGiftResident,
  onClearSelection,
}) => {
  const [tab, setTab] = useState<DockTab>('observe');
  const [seedDraft, setSeedDraft] = useState<string>(String(world.seed));
  const [sayDraft, setSayDraft] = useState<string>('');
  const [signEditDraft, setSignEditDraft] = useState<string>('');
  const [topicDraft, setTopicDraft] = useState<string>('');
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  const signs = getPostedSigns(world);
  const aiBusy = aiStatus.phase === 'thinking';
  const aiFailed = aiStatus.phase === 'error';
  const canStop = isPlaying || aiBusy || queuedRequestCount > 0;
  const statusLabel = aiBusy
    ? `${aiStatus.resident ?? '주민'} · 모델 응답 대기`
    : aiFailed
      ? '모델 요청 실패 · 자동 판단 정지'
      : queuedRequestCount > 0
        ? `사용자 요청 ${queuedRequestCount}건 대기 · 자동 관찰 ${isPlaying ? '켬' : '끔'}`
      : isPlaying
        ? '다음 모델 요청 대기'
        : '자동 판단 정지';

  useEffect(() => {
    setSeedDraft(String(world.seed));
  }, [world.seed]);

  // Auto-scroll live AI conversation feed to the latest message when open
  useEffect(() => {
    if (tab === 'chat' && chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [tab, world.speechHistory.length]);

  const selectedTile =
    selectedTarget && selectedTarget.kind === 'tile'
      ? world.board[selectedTarget.y]?.[selectedTarget.x]
      : null;

  const selectedResident =
    selectedTarget && selectedTarget.kind === 'resident' && selectedTarget.residentName
      ? world.actors.find((a) => a.name === selectedTarget.residentName)
      : null;

  const handleSeedSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Math.max(0, Math.min(2147483647, Number.parseInt(seedDraft, 10) || 42));
    setSeedDraft(String(parsed));
    onNewIsland(parsed, world.size);
  };

  const handleTopicSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = topicDraft.trim();
    onStartConversation(cleaned || undefined);
    setTopicDraft('');
  };

  return (
    <div className="fixed left-1/2 bottom-5 z-20 w-[min(980px,95vw)] -translate-x-1/2 flex flex-col items-center pointer-events-none">
      {/* Contextual inline inspector strip above dock (only when user inspects a tile or resident) */}
      {!collapsed && selectedTarget && (
        <div className="pointer-events-auto mb-2 w-full max-w-[740px] rounded-xl bg-[#131c1a]/95 border border-white/12 px-4 py-2.5 shadow-xl flex flex-wrap items-center justify-between gap-3 text-xs text-[#e5efe9]">
          {selectedResident ? (
            <>
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className="inline-block w-2.5 h-2.5 rounded-sm shrink-0"
                  style={{ backgroundColor: RESIDENT_META[selectedResident.name].color }}
                />
                <div className="min-w-0">
                  <div className="font-semibold text-[#f3f8f5] flex flex-wrap items-center gap-1.5">
                    <span>{selectedResident.name}</span>
                    <span className="text-[#8ea398] font-normal">·</span>
                    <span className="text-[#8adab9] font-normal">
                      {ACTIVITY_LABELS[selectedResident.activity]}
                    </span>
                    <span className="text-[#8ea398] font-normal">·</span>
                    <span className="text-[#b8cdc2] font-normal">기분 {selectedResident.mood}</span>
                    <span className="text-[#8ea398] font-normal">·</span>
                    <span className="font-mono-num text-[#c7d8cf] font-normal">
                      나무 {selectedResident.bag.wood} / 돌 {selectedResident.bag.stone}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#9eb5aa] truncate">
                    {RESIDENT_META[selectedResident.name].trait} · 기억 {selectedResident.memory?.length ?? 0}개
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <input
                  type="text"
                  value={sayDraft}
                  onChange={(e) => setSayDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && sayDraft.trim()) {
                      onResidentSay(selectedResident.name, sayDraft);
                      setSayDraft('');
                    }
                  }}
                  placeholder={`${selectedResident.name}에게 요청하기...`}
                  title="입력한 요청을 모델에 전달합니다. 주민의 답변과 행동은 모델이 결정합니다."
                  maxLength={160}
                  className="w-40 sm:w-48 rounded-lg bg-[#0d1412] border border-white/14 px-2.5 py-1.5 text-xs text-white placeholder:text-[#6f857a] focus:outline-none focus:border-[#53b88d]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!sayDraft.trim()) return;
                    onResidentSay(selectedResident.name, sayDraft);
                    setSayDraft('');
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#286752] hover:bg-[#317c63] px-2.5 py-1.5 font-medium text-white transition-colors whitespace-nowrap shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  요청하기
                </button>
                <button
                  type="button"
                  onClick={() => onGiftResident(selectedResident.name)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#1d2a26] hover:bg-[#263832] border border-white/10 px-2.5 py-1.5 font-medium text-[#d8e6de] transition-colors whitespace-nowrap shrink-0"
                  title="나무 +2, 돌 +2 선물"
                >
                  <Gift className="w-3.5 h-3.5" />
                  재료 +2
                </button>
                <button
                  type="button"
                  onClick={() => onSelectCamera('follow', selectedResident.name)}
                  className="rounded-lg bg-[#1d2a26] hover:bg-[#263832] border border-white/10 px-2.5 py-1.5 font-medium text-[#d8e6de] transition-colors whitespace-nowrap shrink-0"
                >
                  추적
                </button>
                <button
                  type="button"
                  onClick={onClearSelection}
                  className="rounded-lg px-2 py-1.5 text-[#8ea398] hover:text-white transition-colors whitespace-nowrap shrink-0"
                >
                  닫기
                </button>
              </div>
            </>
          ) : selectedTile ? (
            <>
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="font-mono-num font-semibold text-[#63e2b7]">
                  ({selectedTarget.x}, {selectedTarget.y})
                </span>
                <span className="text-[#798f84]">·</span>
                <span className="text-[#a4bfb2] shrink-0">{BIOME_LABELS[selectedTile.biome]}</span>
                <span className="text-[#798f84]">·</span>
                <span className="text-[#eef5f0] font-medium truncate">
                  {selectedTile.blocks && selectedTile.blocks.length > 0
                    ? `블록 ${selectedTile.blocks.length}단 (맨 위: ${VOXEL_BLOCK_LABELS[selectedTile.blocks[selectedTile.blocks.length - 1]]})`
                    : selectedTile.structure
                      ? `${STRUCTURE_LABELS[selectedTile.structure]}${selectedTile.text ? ` — "${selectedTile.text}"` : ''}`
                      : selectedTile.item
                        ? `${MATERIAL_LABELS[selectedTile.item]} 재료`
                        : selectedTile.biome === 'water'
                          ? '잔잔한 연못 물결'
                          : '비어 있는 지형'}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {selectedTile.structure === 'sign' && (
                  <>
                    <input
                      type="text"
                      value={signEditDraft}
                      onChange={(e) => setSignEditDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && signEditDraft.trim()) {
                          onUpdateSign(selectedTarget.x, selectedTarget.y, signEditDraft);
                          setSignEditDraft('');
                        }
                      }}
                      placeholder="새 표지판 문구 입력..."
                      maxLength={64}
                      className="w-44 rounded-lg bg-[#0d1412] border border-white/14 px-2.5 py-1.5 text-xs text-white placeholder:text-[#6f857a] focus:outline-none focus:border-[#53b88d]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!signEditDraft.trim()) return;
                        onUpdateSign(selectedTarget.x, selectedTarget.y, signEditDraft);
                        setSignEditDraft('');
                      }}
                      className="rounded-lg bg-[#286752] hover:bg-[#317c63] px-2.5 py-1.5 font-medium text-white transition-colors whitespace-nowrap shrink-0"
                    >
                      문구 저장
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={onClearSelection}
                  className="rounded-lg px-2 py-1.5 text-[#8ea398] hover:text-white transition-colors whitespace-nowrap shrink-0"
                >
                  닫기
                </button>
              </div>
            </>
          ) : null}
        </div>
      )}

      <div
        className={`pointer-events-auto mb-2 w-full rounded-xl border px-3.5 py-2 shadow-lg ${aiFailed ? 'border-[#b95e53]/60 bg-[#341e1b]/95' : 'border-white/12 bg-[#131c1a]/95'}`}
        role={aiFailed ? 'alert' : 'status'}
      >
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 text-xs">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[#cce3d6]">
            {aiBusy ? <LoaderCircle className="h-3.5 w-3.5 animate-spin text-[#f4c977]" /> : aiFailed ? <CircleAlert className="h-3.5 w-3.5 text-[#ffaca1]" /> : <Cpu className="h-3.5 w-3.5 text-[#87bea3]" />}
            <span className={`font-semibold ${aiFailed ? 'text-[#ffb9ac]' : ''}`}>{statusLabel}</span>
            <span className="max-w-[220px] truncate font-mono text-[11px] text-[#9cb7a8]" title={aiSettings.model}>{aiSettings.model}</span>
            <span className="text-[11px] text-[#9cb7a8]">현재 섬 처리 완료 {aiStatus.completed}회</span>
            {aiBusy && queuedRequestCount > 0 && <span className="text-[11px] text-[#b9c9ad]">다음 요청 {queuedRequestCount}건</span>}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {aiFailed && !canStop && <button type="button" onClick={onTogglePlay} className="rounded-lg bg-[#6f3a2f] px-2.5 py-1 font-medium text-[#ffe0d3] hover:bg-[#894737]">관찰 재시작</button>}
            <button type="button" onClick={() => { setTab('ai'); if (collapsed) onToggleCollapsed(); }} className="rounded-lg bg-white/5 px-2.5 py-1 text-[#d4e8dc] hover:bg-white/10">모델 · 로그</button>
          </div>
        </div>
        {aiFailed && aiStatus.error && <p className="mt-1.5 max-h-16 overflow-y-auto break-words text-[11px] leading-relaxed text-[#ecc2b9]">{aiStatus.error}</p>}
      </div>

      {/* Collapse / Expand Handle (Zen Mode — keyboard shortcut H) */}
      <button
        type="button"
        onClick={onToggleCollapsed}
        className="pointer-events-auto mb-1.5 inline-flex items-center gap-1.5 rounded-lg bg-[#131c1a]/92 hover:bg-[#1b2724] border border-white/12 px-3 py-1 text-[11px] font-medium text-[#b9ccc2] hover:text-white shadow-md transition-colors whitespace-nowrap shrink-0"
        title="컨트롤 접기/펼치기 (단축키 H)"
      >
        {collapsed ? (
          <>
            <ChevronUp className="w-3.5 h-3.5" />
            <span>컨트롤 열기 (H)</span>
          </>
        ) : (
          <>
            <ChevronDown className="w-3.5 h-3.5" />
            <span>컨트롤 숨기기 (H)</span>
          </>
        )}
      </button>

      {/* Main Unified Collapsible Bottom Dock (NO backdrop-filter over WebGL) */}
      <div
        className={`pointer-events-auto w-full rounded-2xl bg-[#121a18]/95 border border-white/12 shadow-2xl transition-all duration-200 origin-bottom ${
          collapsed
            ? 'translate-y-[120%] opacity-0 pointer-events-none h-0 overflow-hidden border-0'
            : 'translate-y-0 opacity-100'
        }`}
      >
        {/* Top Row: Segmented Tabs + Clean Unboxed Metadata */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 pt-2.5 pb-2 border-b border-white/8">
          <div className="flex max-w-full items-center gap-1 bg-[#0b1110] p-1 rounded-xl border border-white/6 overflow-x-auto">
            {(
              [
                { id: 'observe', label: '자율 관찰', icon: Eye },
                { id: 'chat', label: `AI 대화 (${world.speechHistory.length})`, icon: MessageCircle },
                { id: 'ai', label: '모델 · 로그', icon: Cpu },
                { id: 'build', label: '자유 건축', icon: Hammer },
                { id: 'world', label: '환경 · 시점', icon: Camera },
                { id: 'log', label: `기록 (${world.logs.length})`, icon: ScrollText },
              ] as Array<{ id: DockTab; label: string; icon: React.ComponentType<{ className?: string }> }>
            ).map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#234f40] text-white'
                      : 'text-[#9bb0a5] hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* Unboxed quiet metadata with typographic separators */}
          <div className="flex items-center gap-2 text-xs text-[#9eb3a8] px-1">
            {world.activeConversation && (
              <>
                <span className="text-[#7be3ba] font-medium truncate max-w-[180px]">
                  대화 중 · {world.activeConversation.topic}
                </span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <span className="font-mono-num">행동 {world.step}회</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">
              {hoveredTile && world.board[hoveredTile.y]?.[hoveredTile.x]
                ? `${BIOME_LABELS[world.board[hoveredTile.y][hoveredTile.x].biome]} (${hoveredTile.x}, ${hoveredTile.y})${
                    world.board[hoveredTile.y][hoveredTile.x].blocks?.length
                      ? ` · 블록 ${world.board[hoveredTile.y][hoveredTile.x].blocks!.length}단`
                      : ''
                  }`
                : `${world.size}×${world.size} 오픈월드`}
            </span>
          </div>
        </div>

        {/* Active Tab Content */}
        <div className="max-h-[48vh] overflow-y-auto px-4 py-3 thin-scroll">
          {tab === 'ai' && <AiPanel settings={aiSettings} status={aiStatus} traces={aiTraces} onChangeSettings={onChangeAiSettings} />}
          {tab === 'observe' && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                {/* Playback & speed */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={onTogglePlay}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      canStop
                        ? 'bg-[#b46537] hover:bg-[#c57242] text-white'
                        : 'bg-[#2a735a] hover:bg-[#338a6c] text-white'
                    }`}
                  >
                    {canStop ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    <span>{canStop ? (isPlaying ? '일시 정지' : '요청 취소') : '관찰 시작'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={onStepOnce}
                    disabled={aiBusy || queuedRequestCount > 0}
                    className="inline-flex items-center gap-1 rounded-xl bg-[#1b2724] hover:bg-[#243430] border border-white/10 px-3 py-2 text-xs font-medium text-[#ddeae3] transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
                    title="다음 주민이 한 턴 판단합니다. 거절되면 보정 요청 1회를 추가해 모델을 최대 2번 호출합니다."
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                    <span>모델 1회</span>
                  </button>

                  <div className="flex items-center gap-1 bg-[#0b1110] p-1 rounded-xl border border-white/6">
                    {[1, 2, 4].map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => onChangeSpeed(s)}
                        className={`font-mono-num rounded-lg px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          speed === s
                            ? 'bg-[#22342e] text-white'
                            : 'text-[#8ba196] hover:text-white'
                        }`}
                      >
                        {s}×
                      </button>
                    ))}
                  </div>
                </div>

                {/* Autonomy level + AI Build Pace + Festival */}
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1 bg-[#0b1110] p-1 rounded-xl border border-white/6">
                    {AUTONOMY_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onChangeAutonomy(opt.id)}
                        className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          autonomy === opt.id
                            ? 'bg-[#285c4b] text-white'
                            : 'text-[#8ba196] hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1 bg-[#0b1110] pl-2 pr-1 py-1 rounded-xl border border-white/6">
                    <Wand2 className="w-3.5 h-3.5 text-[#7ccfb0] shrink-0" />
                    <span className="text-[11px] text-[#8ea398] pr-1 whitespace-nowrap">AI 건축</span>
                    {BUILD_PACE_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onChangeAiBuildPace(opt.id)}
                        title={opt.title}
                        className={`rounded-lg px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          aiBuildPace === opt.id
                            ? 'bg-[#285c4b] text-white'
                            : 'text-[#8ba196] hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={onTriggerFestival}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#243731] hover:bg-[#2f4941] border border-white/10 px-3 py-1.5 text-xs font-medium text-[#e7f5ee] transition-colors whitespace-nowrap shrink-0"
                  >
                    <PartyPopper className="w-3.5 h-3.5 text-[#f4c977]" />
                    <span>축제 제안</span>
                  </button>
                </div>
              </div>

              {/* Resident live status & follow row + Seed form */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1 border-t border-white/6">
                <div className="flex flex-wrap items-center gap-2">
                  {world.actors.map((actor) => {
                    const meta = RESIDENT_META[actor.name];
                    const isFollowing = cameraPreset === 'follow' && followResident === actor.name;
                    return (
                      <button
                        key={actor.name}
                        type="button"
                        onClick={() => onSelectCamera('follow', actor.name)}
                        className={`inline-flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs border transition-colors whitespace-nowrap shrink-0 ${
                          isFollowing
                            ? 'bg-[#1f342d] border-[#53b88d] text-white'
                            : 'bg-[#172220] hover:bg-[#1e2d29] border-white/8 text-[#d7e5dd]'
                        }`}
                        title={`${actor.name} 카메라 추적`}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: meta.color }}
                        />
                        <span className="font-semibold">{actor.name}</span>
                        <span className="text-[#88a196]">·</span>
                        <span className="text-[#a8c4b6]">
                          {aiBusy && aiStatus.resident === actor.name ? '모델 판단 중' : ACTIVITY_LABELS[actor.activity]}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <form onSubmit={handleSeedSubmit} className="flex items-center gap-1.5">
                  <label className="text-[11px] text-[#8ea398] whitespace-nowrap">시드</label>
                  <input
                    type="number"
                    min={0}
                    max={2147483647}
                    value={seedDraft}
                    onChange={(e) => setSeedDraft(e.target.value)}
                    className="font-mono-num w-20 rounded-lg bg-[#0b1110] border border-white/12 px-2 py-1.5 text-xs text-white focus:outline-none focus:border-[#53b88d]"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-[#1c2926] hover:bg-[#263834] border border-white/10 px-2.5 py-1.5 text-xs font-medium text-[#ddeae3] transition-colors whitespace-nowrap shrink-0"
                  >
                    적용
                  </button>
                </form>
              </div>
            </div>
          )}

          {tab === 'chat' && (
            <div className="space-y-2.5">
              {/* Live multi-turn AI-to-AI conversation feed */}
              <div
                ref={chatScrollRef}
                className="max-h-36 overflow-y-auto thin-scroll pr-1 space-y-1.5"
              >
                {world.speechHistory.length === 0 ? (
                  <p className="text-xs text-[#8ea398] py-3 text-center">
                    아직 나눈 대화가 없어요. 아래에서 주제를 던져주거나 &quot;새 대화 시작&quot;을 눌러보세요!
                  </p>
                ) : (
                  world.speechHistory.slice(-24).map((msg, idx, arr) => {
                    const prev = idx > 0 ? arr[idx - 1] : null;
                    const showTopicHeader = !prev || prev.conversationId !== msg.conversationId;
                    const speakerMeta = RESIDENT_META[msg.speaker];
                    return (
                      <div key={msg.id} className="space-y-1">
                        {showTopicHeader && (
                          <div className="flex items-center gap-2 pt-1 text-[11px] text-[#87a295]">
                            <span className="font-medium text-[#79d8b3]">{msg.topic}</span>
                            <span className="h-px flex-1 bg-white/8" />
                          </div>
                        )}
                        <div className="flex items-baseline gap-2 text-xs leading-relaxed">
                          <span
                            className="inline-block w-2 h-2 rounded-xs shrink-0 translate-y-[-1px]"
                            style={{ backgroundColor: speakerMeta.color }}
                          />
                          <span className="font-semibold text-[#edf5f0] shrink-0">{msg.speaker}</span>
                          <span className="text-[10px] text-[#86b99b] shrink-0">{msg.source === 'model' ? '모델' : '이전 기록'}</span>
                          <span className="text-[11px] text-[#7f978c] shrink-0">→ {msg.listener}</span>
                          <span className="text-[#d3e2da] break-keep">{msg.text}</span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Conversation starter + custom topic prompt */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/8">
                <form onSubmit={handleTopicSubmit} className="flex items-center gap-1.5 flex-1 min-w-[260px]">
                  <input
                    type="text"
                    value={topicDraft}
                    onChange={(e) => setTopicDraft(e.target.value)}
                    maxLength={48}
                    placeholder="AI 주민들에게 던질 대화 주제 입력 (예: 밤바다 캠핑)..."
                    className="flex-1 rounded-xl bg-[#0b1110] border border-white/14 px-3 py-1.5 text-xs text-white placeholder:text-[#6f857a] focus:outline-none focus:border-[#53b88d]"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#2a735a] hover:bg-[#338a6c] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>{topicDraft.trim() ? '주제로 대화' : '새 대화 시작'}</span>
                  </button>
                </form>

                <div className="flex items-center gap-1.5 flex-wrap">
                  {QUICK_TOPICS.map((topic) => (
                    <button
                      key={topic}
                      type="button"
                      onClick={() => onStartConversation(topic)}
                      className="rounded-lg bg-[#182421] hover:bg-[#22342f] border border-white/10 px-2.5 py-1 text-[11px] font-medium text-[#cde0d6] transition-colors whitespace-nowrap shrink-0"
                    >
                      {topic}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'build' && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {BUILD_TOOLS.map((tool) => {
                  const Icon = tool.icon;
                  const active = activeTool === tool.id;
                  return (
                    <button
                      key={tool.id}
                      type="button"
                      onClick={() => onSelectTool(tool.id)}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? tool.id === 'erase'
                            ? 'bg-[#7d3535] border-[#d46b6b] text-white'
                            : 'bg-[#26634e] border-[#59be97] text-white'
                          : 'bg-[#172220] hover:bg-[#20302c] border-white/8 text-[#cfe0d7]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{tool.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#9cb3a8]">
                {activeTool === 'sign' ? (
                  <div className="flex items-center gap-2 flex-1 min-w-[240px]">
                    <span className="whitespace-nowrap text-[#cfe0d7] font-medium">표지판 문구</span>
                    <input
                      type="text"
                      value={customSignText}
                      onChange={(e) => onChangeCustomSignText(e.target.value)}
                      maxLength={64}
                      placeholder="표지판에 새길 문구를 입력하세요..."
                      className="flex-1 max-w-md rounded-lg bg-[#0b1110] border border-white/14 px-3 py-1.5 text-xs text-white placeholder:text-[#6f857a] focus:outline-none focus:border-[#53b88d]"
                    />
                  </div>
                ) : (
                  <span>
                    {activeTool === 'inspect'
                      ? '섬의 타일이나 주민을 클릭해 상태를 확인하고 대화할 수 있어요.'
                      : activeTool.startsWith('block_')
                        ? '타일을 클릭할 때마다 블록이 위로 1단씩 쌓여요 (최대 6단). 철거 도구로 맨 위 블록부터 부술 수 있어요.'
                        : activeTool === 'erase'
                          ? '타일을 클릭하면 쌓인 블록의 맨 윗단부터 부수거나, 구조물·재료를 깔끔하게 철거해요.'
                          : '원하는 3D 타일을 클릭해 자유롭게 배치해 보세요. 주민들이 달려와 반응할 거예요!'}
                  </span>
                )}
              </div>
            </div>
          )}

          {tab === 'world' && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Time of Day */}
              <div className="flex items-center gap-2">
                <span className="text-xs text-[#8ea398] whitespace-nowrap">시간대</span>
                <div className="flex items-center gap-1 bg-[#0b1110] p-1 rounded-xl border border-white/6">
                  {TIME_OPTIONS.map((t) => {
                    const Icon = t.icon;
                    const active = timeOfDay === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => onChangeTimeOfDay(t.id)}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'bg-[#285c4b] text-white'
                            : 'text-[#9bb0a5] hover:text-white'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{t.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Camera Presets */}
              <div className="flex items-center gap-2">
                <span className="text-xs text-[#8ea398] whitespace-nowrap">카메라</span>
                <div className="flex items-center gap-1 bg-[#0b1110] p-1 rounded-xl border border-white/6">
                  {(
                    [
                      { id: 'overview', label: '전경' },
                      { id: 'isometric', label: '등각' },
                      { id: 'close', label: '근접' },
                      { id: 'follow', label: '주민 추적' },
                    ] as Array<{ id: CameraPreset; label: string }>
                  ).map((cam) => (
                    <button
                      key={cam.id}
                      type="button"
                      onClick={() => onSelectCamera(cam.id, followResident)}
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        cameraPreset === cam.id
                          ? 'bg-[#285c4b] text-white'
                          : 'text-[#9bb0a5] hover:text-white'
                      }`}
                    >
                      {cam.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Open-World Size & Audio/Labels */}
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1 bg-[#0b1110] p-1 rounded-xl border border-white/6">
                  {WORLD_SIZES.map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => onNewIsland(world.seed, sz)}
                      className={`font-mono-num rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        world.size === sz
                          ? 'bg-[#285c4b] text-white'
                          : 'text-[#9bb0a5] hover:text-white'
                      }`}
                    >
                      {sz}×{sz}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={onToggleLabels}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    showLabels
                      ? 'bg-[#1c2e28] border-[#4ca885]/50 text-[#e4f3ec]'
                      : 'bg-[#141d1b] border-white/10 text-[#8ca398]'
                  }`}
                >
                  말풍선 {showLabels ? '켬' : '끔'}
                </button>

                <button
                  type="button"
                  onClick={onToggleAudio}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    audioEnabled
                      ? 'bg-[#1c2e28] border-[#4ca885]/50 text-[#e4f3ec]'
                      : 'bg-[#141d1b] border-white/10 text-[#8ca398]'
                  }`}
                >
                  {audioEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                  <span>효과음</span>
                </button>
              </div>
            </div>
          )}

          {tab === 'log' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 max-h-40">
              <div className="md:col-span-2 overflow-y-auto thin-scroll pr-2 space-y-1 max-h-36">
                {world.logs
                  .slice(-28)
                  .reverse()
                  .map((entry) => (
                    <div
                      key={entry.id}
                      className="flex items-baseline gap-2 text-xs leading-relaxed text-[#d7e5dd]"
                    >
                      <span className="font-mono-num text-[11px] text-[#758d82] shrink-0">
                        #{entry.step}
                      </span>
                      <span className="font-semibold text-[#94d8bc] shrink-0">{entry.agent}</span>
                      <span className="text-[10px] text-[#83a694] shrink-0" title={entry.requestId ? `모델 요청 ${entry.requestId}` : undefined}>
                        {entry.source === 'model' ? '모델' : entry.source === 'user' || entry.kind === 'user' ? '사용자' : '이전 기록'}
                      </span>
                      <span className="text-[#c8d8d0] break-keep">{entry.description}</span>
                    </div>
                  ))}
              </div>

              <div className="border-t md:border-t-0 md:border-l border-white/10 pt-2 md:pt-0 md:pl-3 overflow-y-auto thin-scroll max-h-36">
                <div className="text-[11px] font-semibold text-[#9bb3a8] mb-1.5">
                  섬에 남겨진 표지판 ({signs.length})
                </div>
                {signs.length === 0 ? (
                  <p className="text-xs text-[#6f867b]">
                    아직 세워진 표지판이 없어요. 자유 건축에서 직접 세우거나 주민들을 지켜보세요.
                  </p>
                ) : (
                  <ul className="space-y-1">
                    {signs.map((s) => (
                      <li key={`${s.x}-${s.y}`} className="text-xs text-[#d9e7e0] flex gap-1.5">
                        <span className="font-mono-num text-[#77b89c] shrink-0">
                          ({s.x},{s.y})
                        </span>
                        <span className="truncate">{s.text}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
