import React, { useState } from 'react';
import { CloudLightning, Play, RotateCcw, ShieldCheck } from 'lucide-react';
import type { StormPolicy, StormResult, StormStepLog } from '../types/sandbox';
import { runStormSimulation, SHELTER_GOAL, STORM_TURNS } from '../sim/stormEngine';

const POLICY_LABELS: Record<StormPolicy, string> = {
  hints: '협력 전략 · 힌트 켬',
  smart: '자율 전략 · 힌트 끔',
  random: '무작위 기준선',
};

export const StormModeView: React.FC = () => {
  const [seed, setSeed] = useState<number>(42);
  const [policy, setPolicy] = useState<StormPolicy>('hints');
  const [activeResult, setActiveResult] = useState<StormResult | null>(null);
  const [logs, setLogs] = useState<StormStepLog[]>([]);
  const [comparisons, setComparisons] = useState<Record<string, StormResult>>({});

  const handleRun = (e: React.FormEvent) => {
    e.preventDefault();
    const safeSeed = Math.max(0, Math.min(2147483647, Number(seed) || 42));
    const run = runStormSimulation(safeSeed, policy);
    setActiveResult(run.result);
    setLogs(run.logs);
    setComparisons((prev) => {
      const hasDifferentSeed = Object.values(prev).some((r) => r.seed !== safeSeed);
      const base = hasDifferentSeed ? {} : prev;
      return { ...base, [policy]: run.result };
    });
  };

  const handleRunAllThree = () => {
    const safeSeed = Math.max(0, Math.min(2147483647, Number(seed) || 42));
    const policies: StormPolicy[] = ['hints', 'smart', 'random'];
    const nextMap: Record<string, StormResult> = {};
    let lastRun = runStormSimulation(safeSeed, 'hints');
    for (const p of policies) {
      const r = runStormSimulation(safeSeed, p);
      nextMap[p] = r.result;
      if (p === policy) lastRun = r;
    }
    setComparisons(nextMap);
    setActiveResult(lastRun.result);
    setLogs(lastRun.logs);
  };

  const shelterPct = activeResult
    ? Math.min(100, Math.round((activeResult.shelter / SHELTER_GOAL) * 100))
    : 0;

  return (
    <div className="w-full h-full overflow-y-auto thin-scroll bg-[#0f191b] text-[#e7f1ee] pt-20 pb-12 px-4 sm:px-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs text-[#8db2a8]">
            <span>폭풍 전의 섬</span>
            <span aria-hidden="true">·</span>
            <span>{STORM_TURNS}턴 협동 생존 실험</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
            열 턴 뒤 폭풍이 오기 전에 공동 대피소를 완성하세요
          </h1>
          <p className="text-sm text-[#a6c0b9] max-w-2xl leading-relaxed">
            세 주민(Nori, Mugi, Sora)이 나무를 모아 공동 대피소 {SHELTER_GOAL}점을 채우고, 짝수 턴마다
            식량을 나누어 먹어야 생존합니다. 같은 시드에서 힌트 정책과 무작위 정책을 나란히 비교할 수 있어요.
          </p>
        </div>

        {/* Control Bar */}
        <form
          onSubmit={handleRun}
          className="rounded-2xl bg-[#152326] border border-[#2a4245] p-4 flex flex-wrap items-end gap-3"
        >
          <label className="flex flex-col gap-1.5 text-xs text-[#9cb8b1]">
            <span>행동 정책</span>
            <select
              value={policy}
              onChange={(e) => setPolicy(e.target.value as StormPolicy)}
              className="rounded-xl bg-[#0e181a] border border-[#325154] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#78cfb8]"
            >
              <option value="hints">{POLICY_LABELS.hints}</option>
              <option value="smart">{POLICY_LABELS.smart}</option>
              <option value="random">{POLICY_LABELS.random}</option>
            </select>
          </label>

          <label className="flex flex-col gap-1.5 text-xs text-[#9cb8b1]">
            <span>섬 시드</span>
            <input
              type="number"
              min={0}
              max={2147483647}
              value={seed}
              onChange={(e) => setSeed(Number(e.target.value))}
              className="font-mono-num w-28 rounded-xl bg-[#0e181a] border border-[#325154] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#78cfb8]"
            />
          </label>

          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#76ccb5] hover:bg-[#8cdbc5] text-[#0c1a19] font-semibold px-4 py-2 text-sm transition-colors whitespace-nowrap shrink-0"
          >
            <Play className="w-4 h-4" />
            <span>실험 실행</span>
          </button>

          <button
            type="button"
            onClick={handleRunAllThree}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1e3337] hover:bg-[#274247] border border-[#36595d] text-[#dcf0ea] font-medium px-4 py-2 text-sm transition-colors whitespace-nowrap shrink-0"
          >
            <CloudLightning className="w-4 h-4" />
            <span>3가지 정책 한 번에 비교</span>
          </button>

          {activeResult && (
            <button
              type="button"
              onClick={() => {
                setActiveResult(null);
                setLogs([]);
                setComparisons({});
              }}
              className="inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs text-[#93b0a8] hover:text-white transition-colors ml-auto whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>초기화</span>
            </button>
          )}
        </form>

        {/* Results Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Shelter & Agents Summary */}
          <div className="lg:col-span-7 space-y-5">
            <section className="rounded-2xl bg-[#152326] border border-[#2a4245] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-white">공동 대피소 및 주민 현황</h2>
                <span className="font-mono-num text-xs text-[#8db2a8]">
                  {activeResult ? `${POLICY_LABELS[activeResult.policy]} · 시드 ${activeResult.seed}` : '대기 중'}
                </span>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#aac4bd]">공동 대피소 진행률</span>
                  <span className="font-mono-num font-semibold text-[#8fe0c9]">
                    {activeResult ? activeResult.shelter : 0} / {SHELTER_GOAL} ({shelterPct}%)
                  </span>
                </div>
                <div className="h-3 w-full rounded-full bg-[#0d1618] overflow-hidden border border-[#24393c]">
                  <div
                    className="h-full bg-[#6ec8b0] transition-all duration-300"
                    style={{ width: `${shelterPct}%` }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {(activeResult?.agents ?? [
                  { name: 'Nori' as const, food: 0, wood: 0, missed: 0 },
                  { name: 'Mugi' as const, food: 0, wood: 0, missed: 0 },
                  { name: 'Sora' as const, food: 0, wood: 0, missed: 0 },
                ]).map((agent) => {
                  const survived = activeResult ? activeResult.survivors.includes(agent.name) : false;
                  return (
                    <div
                      key={agent.name}
                      className="rounded-xl bg-[#101c1e] border border-[#273d40] p-3.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-sm text-[#ffe2a8]">{agent.name}</span>
                        {activeResult && (
                          <span
                            className={`text-[11px] font-medium ${
                              survived ? 'text-[#7fd9be]' : 'text-[#e88a7d]'
                            }`}
                          >
                            {survived ? '생존' : '탈락'}
                          </span>
                        )}
                      </div>
                      <div className="font-mono-num text-xs text-[#b5ccc5]">
                        식량 {agent.food} · 나무 {agent.wood}
                      </div>
                      <div className="font-mono-num text-[11px] text-[#83a098]">
                        굶은 끼니 {agent.missed}회
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Side-by-side policy comparison */}
            <section className="rounded-2xl bg-[#152326] border border-[#2a4245] p-5 space-y-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#7fd9be]" />
                <h2 className="font-display text-base font-semibold text-white">정책별 폭풍 결과 비교</h2>
              </div>
              {Object.keys(comparisons).length === 0 ? (
                <p className="text-xs text-[#88a59d]">
                  위에서 실험을 실행하거나 "3가지 정책 한 번에 비교"를 누르면 같은 시드 결과가 나란히 기록됩니다.
                </p>
              ) : (
                <div className="divide-y divide-[#23393c]">
                  {(['hints', 'smart', 'random'] as StormPolicy[]).map((p) => {
                    const row = comparisons[p];
                    if (!row) return null;
                    return (
                      <div
                        key={p}
                        className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <span className="font-semibold text-[#e6f3ef]">{POLICY_LABELS[p]}</span>
                        <div className="font-mono-num flex items-center gap-3 text-[#b5ccc5]">
                          <span>생존 {row.survivors.length}/3</span>
                          <span>·</span>
                          <span>대피소 {row.shelter}/{row.shelterGoal}</span>
                          <span>·</span>
                          <span>나눔 {row.shares}회</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          {/* Action Log */}
          <section className="lg:col-span-5 rounded-2xl bg-[#152326] border border-[#2a4245] p-5 flex flex-col max-h-[500px]">
            <h2 className="font-display text-base font-semibold text-white mb-3">10턴 행동 기록</h2>
            {logs.length === 0 ? (
              <p className="text-xs text-[#88a59d]">
                실험을 시작하면 매 턴 세 주민의 선택과 짝수 턴 식사 결과가 차례대로 표시됩니다.
              </p>
            ) : (
              <ol className="overflow-y-auto thin-scroll space-y-1.5 pr-1 text-xs">
                {logs.map((item) => (
                  <li
                    key={item.id}
                    className={`py-1 px-2 rounded-lg leading-relaxed ${
                      item.kind === 'result'
                        ? 'bg-[#1c3436] text-[#9de8d2] font-semibold'
                        : item.kind === 'meal'
                          ? 'bg-[#1a292b] text-[#f2d699]'
                          : 'text-[#c4d8d2]'
                    }`}
                  >
                    {item.text}
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
