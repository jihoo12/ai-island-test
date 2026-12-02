import { useEffect, useState } from 'react';
import { Download, Save } from 'lucide-react';
import { MODEL_PRESETS, summarizeTracesByModel } from '../ai/modelComparison';
import type { AiRuntimeStatus, AiSettings, AiTrace, SelectionMode } from '../types/ai';

interface AiPanelProps {
  settings: AiSettings;
  status: AiRuntimeStatus;
  traces: AiTrace[];
  onChangeSettings: (settings: AiSettings) => void;
}

const TRACE_LABELS: Record<AiTrace['status'], string> = {
  pending: '응답 대기',
  applied: '실행됨',
  rejected: '검증 거절 · 실행 안 함',
  error: '오류 · 실행 안 함',
  cancelled: '취소됨',
};

const TRACE_COLORS: Record<AiTrace['status'], string> = {
  pending: 'text-[#f4c977]',
  applied: 'text-[#83dfb7]',
  rejected: 'text-[#f4c977]',
  error: 'text-[#ffaca1]',
  cancelled: 'text-[#9ab1a6]',
};

const inputClass = 'w-full rounded-lg border border-white/14 bg-[#0b1110] px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#59be97] disabled:opacity-50';
const codeClass = 'mt-1 max-h-48 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-[#080e0c] p-2.5 font-mono text-[11px] leading-relaxed text-[#c7dacf]';

function TraceEntry({ trace }: { trace: AiTrace }) {
  const time = new Date(trace.at).toLocaleTimeString('ko-KR', { hour12: false });
  const selectionProtocol = trace.protocol === 'legal-choice-v1' || trace.protocol === 'legal-choice-two-stage-v1' || trace.protocol === 'conversation-v1';
  const selectedChoice = trace.offeredChoices?.find((choice) => choice.id === trace.choiceId);
  const showReason = trace.status === 'rejected' || trace.status === 'error' || trace.status === 'cancelled';
  return (
    <details className="rounded-xl border border-white/10 bg-[#14201b] px-3 py-2">
      <summary className="cursor-pointer text-xs text-[#dbe9e1]">
        <span className="ml-1 font-mono-num text-[#8aa99a]">{time}</span>
        <span className="ml-2 font-semibold">{trace.resident}</span>
        <span className={`ml-2 font-medium ${TRACE_COLORS[trace.status]}`}>{TRACE_LABELS[trace.status]}</span>
        {trace.attempt && <span className="ml-2 text-[#b7bfdc]">{trace.attempt === 2 ? '보정 재요청 2/2' : '첫 요청'}</span>}
        {trace.decision && <span className="ml-2 font-mono text-[#adc9bb]">{trace.decision.action}</span>}
        {trace.durationMs !== undefined && <span className="ml-2 text-[#9bb5a7]">{(trace.durationMs / 1000).toFixed(1)}초</span>}
        {showReason && trace.result && <span className={`mt-1 block break-words leading-relaxed ${TRACE_COLORS[trace.status]}`}>{trace.result}</span>}
      </summary>
      <div className="mt-2 space-y-2 text-xs text-[#c8dbd0]">
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[#94afa0]">
          <span>모델: {trace.model}</span>
          {trace.promptTokens !== undefined && <span>입력 {trace.promptTokens} 토큰</span>}
          {trace.outputTokens !== undefined && <span>출력 {trace.outputTokens} 토큰</span>}
          {trace.protocol && <span>응답 형식: {trace.protocol}</span>}
          <span className="break-all">요청: {trace.id}</span>
        </div>
        {trace.retryOf && (
          <p className="break-words rounded-lg border border-[#6b79a8]/30 bg-[#28304b]/30 px-2.5 py-2 text-[11px] leading-relaxed text-[#c1c8e5]">
            앞선 거절 이유를 전달한 보정 재요청입니다. 첫 요청 기록은 그대로 보관합니다.
            <span className="mt-1 block break-all">첫 요청: {trace.retryOf}</span>
          </p>
        )}
        <div className={`rounded-lg bg-black/20 px-2.5 py-2 ${TRACE_COLORS[trace.status]}`}>
          <span className="font-semibold">{trace.status === 'applied' ? '실제 실행 결과' : '처리 결과'}: </span>
          {trace.result || (trace.status === 'pending' ? 'Ollama 응답을 기다리고 있습니다.' : TRACE_LABELS[trace.status])}
        </div>
        {trace.category && (
          <details>
            <summary className="cursor-pointer">1단계 · 행동 종류: {trace.category.selected ?? '미선택'}</summary>
            <p className="mt-1 text-[11px] text-[#94afa0]">후보: {trace.category.available.join(', ')}</p>
            {trace.category.result && <p>{trace.category.result}</p>}
            <pre className={codeClass}>{trace.category.response ?? '받은 응답이 없습니다.'}</pre>
            <pre className={codeClass}>{trace.category.input}</pre>
          </details>
        )}
        {trace.choiceId !== undefined && (
          <div className="rounded-lg bg-black/20 px-2.5 py-2">
            <span className="font-semibold">모델이 고른 선택 ID: </span><code className="break-all">{trace.choiceId}</code>
            {trace.offeredChoices && !selectedChoice && <p className="mt-1 text-[#f4c977]">이 요청에서 제공한 후보에 없는 ID입니다.</p>}
            {selectedChoice && !trace.decision && <pre className={codeClass}>{JSON.stringify(selectedChoice, null, 2)}</pre>}
          </div>
        )}
        {trace.decision && (
          <details>
            <summary className="cursor-pointer">{selectionProtocol
              ? `선택에서 해석한 행동 · ${trace.status === 'applied' ? '실행됨' : '미실행'}`
              : trace.status === 'applied' ? '실행한 모델 결정' : '모델이 제안한 결정'}</summary>
            <pre className={codeClass}>{JSON.stringify(trace.decision, null, 2)}</pre>
          </details>
        )}
        {trace.offeredChoices && (
          <details>
            <summary className="cursor-pointer">구체 행동 후보 · {trace.offeredChoices.length}개</summary>
            <p className="mt-1 text-[11px] leading-relaxed text-[#94afa0]">후보의 좌표와 인자는 앱이 계산합니다. 모델은 그중 선택 ID를 고르고 문구와 기억을 작성합니다. 실행 직전 세계 상태로 다시 검증합니다.</p>
            <pre className={codeClass}>{JSON.stringify(trace.offeredChoices, null, 2)}</pre>
          </details>
        )}
        <details>
          <summary className="cursor-pointer">모델 답변 원문</summary>
          <pre className={codeClass}>{trace.response ?? '수신한 모델 답변이 없습니다.'}</pre>
        </details>
        <details>
          <summary className="cursor-pointer">Ollama HTTP 응답 원문</summary>
          <pre className={codeClass}>{trace.rawResponse ?? '수신한 HTTP 응답 본문이 없습니다.'}</pre>
        </details>
        <details>
          <summary className="cursor-pointer">모델에 보낸 메시지</summary>
          <pre className={codeClass}>{trace.input}</pre>
        </details>
      </div>
    </details>
  );
}

export function AiPanel({ settings, status, traces, onChangeSettings }: AiPanelProps) {
  const [model, setModel] = useState(settings.model);
  const [selectionMode, setSelectionMode] = useState<SelectionMode>(settings.selectionMode ?? 'flat');
  const [endpoint, setEndpoint] = useState(settings.endpoint);
  const [timeoutSeconds, setTimeoutSeconds] = useState(String(settings.timeoutMs / 1000));
  const busy = status.phase === 'thinking';
  useEffect(() => {
    setModel(settings.model);
    setSelectionMode(settings.selectionMode ?? 'flat');
    setEndpoint(settings.endpoint);
    setTimeoutSeconds(String(settings.timeoutMs / 1000));
  }, [settings.model, settings.endpoint, settings.timeoutMs, settings.selectionMode]);

  const timeout = Number(timeoutSeconds);
  const valid = Boolean(model.trim() && endpoint.trim() && Number.isFinite(timeout) && timeout >= 5 && timeout <= 180);
  const changed = model.trim() !== settings.model || endpoint.trim() !== settings.endpoint || timeout * 1000 !== settings.timeoutMs || selectionMode !== (settings.selectionMode ?? 'flat');
  const counts = traces.reduce<Record<AiTrace['status'], number>>((total, trace) => {
    total[trace.status] += 1;
    return total;
  }, { pending: 0, applied: 0, rejected: 0, error: 0, cancelled: 0 });
  const perModel = summarizeTracesByModel(traces);
  const exportTraces = () => {
    const data = JSON.stringify({ exportedAt: new Date().toISOString(), settingsAtExport: settings, traces }, null, 2);
    const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `island-ollama-traces-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="max-h-72 space-y-3 overflow-y-auto pr-1 thin-scroll">
      <form
        className="space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (!valid || busy || !changed) return;
          onChangeSettings({ model: model.trim(), endpoint: endpoint.trim(), timeoutMs: timeout * 1000, selectionMode });
        }}
      >
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="비교 모델 선택">
          {MODEL_PRESETS.map((preset) => (
            <button
              key={preset.model}
              type="button"
              onClick={() => setModel(preset.model)}
              aria-pressed={model.trim() === preset.model}
              disabled={busy}
              className="rounded-lg border border-white/15 px-2.5 py-1 text-xs text-[#bed8c9] hover:bg-white/5 aria-pressed:border-[#6bb79a] aria-pressed:bg-[#23483b] disabled:opacity-40"
            >
              {preset.label}
            </button>
          ))}
          <span className="text-[11px] text-[#9bb3a6]">현재 사용: <code>{settings.model}</code></span>
        </div>
        <label className="block max-w-xs space-y-1 text-[11px] text-[#9eb9aa]">
          <span>행동 선택 방식</span>
          <select className={inputClass} value={selectionMode} disabled={busy}
            onChange={(event) => setSelectionMode(event.target.value === 'two-stage' ? 'two-stage' : 'flat')}>
            <option value="flat">한 번에 · 전체 후보</option>
            <option value="two-stage">두 단계 · 행동 종류부터</option>
          </select>
        </label>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1.5fr_90px_auto] sm:items-end">
          <label className="space-y-1 text-[11px] text-[#9eb9aa]">
            <span>Ollama 모델</span>
            <input aria-label="Ollama 모델" className={inputClass} value={model} onChange={(event) => setModel(event.target.value)} disabled={busy} required />
          </label>
          <label className="space-y-1 text-[11px] text-[#9eb9aa]">
            <span>채팅 API 주소</span>
            <input aria-label="채팅 API 주소" className={inputClass} value={endpoint} onChange={(event) => setEndpoint(event.target.value)} disabled={busy} required />
          </label>
          <label className="space-y-1 text-[11px] text-[#9eb9aa]">
            <span>제한 시간 (초)</span>
            <input aria-label="제한 시간 (초)" type="number" min={5} max={180} step={1} className={inputClass} value={timeoutSeconds} onChange={(event) => setTimeoutSeconds(event.target.value)} disabled={busy} required />
          </label>
          <button type="submit" disabled={busy || !valid || !changed} className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#286752] px-3 py-2 text-xs font-medium text-white disabled:cursor-not-allowed disabled:opacity-40">
            <Save className="h-3.5 w-3.5" /> 설정 저장
          </button>
        </div>
        <p className="text-[11px] leading-relaxed text-[#9bb3a6]">세 주민은 같은 모델을 사용하며 각자 기억을 유지합니다. 앱이 제시한 후보에서 모델이 행동을 고르고 문구를 작성합니다. 요청은 순서대로 검증·실행합니다. 설정을 저장하면 관찰과 대기 중인 요청이 정지됩니다.</p>
      </form>

      <details className="rounded-xl border border-white/10 bg-[#0d1611] px-3 py-2" open={traces.length === 0 || (status.phase === 'error' && traces.at(-1)?.status === 'error')}>
        <summary className="cursor-pointer text-xs font-medium text-[#cde6d8]">로컬 Ollama 실행 안내</summary>
        <div className="mt-2 space-y-1.5 text-[11px] leading-relaxed text-[#a9c5b5]">
          <p>앱 개발 서버를 실행하는 컴퓨터에서 Ollama를 준비하세요. Ollama가 이미 실행 중이면 그대로 사용하고, 실행 중이 아니면 서버를 켜 둔 뒤 다른 터미널에서 모델을 내려받으세요.</p>
          <pre className="overflow-auto rounded-lg bg-black/25 px-2.5 py-2 font-mono text-[#d6ecde]">{'ollama serve\n# 다른 터미널에서\nollama pull qwen3:0.6b\n# 4B 비교 시 추가로\nollama pull qwen3:4b\n# Gemma 3 4B 비교 시\nollama pull gemma3:4b\n# Gemma 4 E4B 비교 시\nollama pull gemma4:e4b'}</pre>
          <p>기본 주소 <code>/ollama/api/chat</code>은 개발 서버의 로컬 Ollama 프록시를 사용합니다. 준비되면 자율 관찰 탭의 <strong>관찰 시작</strong> 또는 <strong>모델 1회</strong>를 누르세요.</p>
          <p>연결 실패는 관찰을 정지시킵니다. 모델 결정이 거절되면 이유를 전달해 한 번만 보정 요청하고, 두 응답을 각각 기록합니다. 실패한 결정을 대신 만들어 실행하지 않습니다.</p>
          <p><strong>모델 1회</strong>는 한 턴 판단이며 보정까지 포함하면 한 번에 방식은 최대 2회, 두 단계 방식은 최대 4회 모델을 호출합니다. 최초·보정 응답이 모두 거절된 턴이 3회 연속이면 관찰과 대기 요청을 정지합니다.</p>
        </div>
      </details>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2">
        <span className="text-xs font-semibold text-[#cbe4d6]">추론 기록 · 보관 {traces.length}건</span>
        <button type="button" onClick={exportTraces} disabled={traces.length === 0} className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-2.5 py-1 text-[11px] text-[#bed8c9] hover:bg-white/5 disabled:opacity-40">
          <Download className="h-3.5 w-3.5" /> JSON 내보내기
        </button>
      </div>
      <div className="space-y-1.5">
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs" aria-label="보관 중인 요청 처리 현황">
          <span className={TRACE_COLORS.applied}>실행 {counts.applied}</span>
          <span className={TRACE_COLORS.rejected}>거절 {counts.rejected}</span>
          <span className={TRACE_COLORS.error}>오류 {counts.error}</span>
          <span className={TRACE_COLORS.cancelled}>취소 {counts.cancelled}</span>
          {counts.pending > 0 && <span className={TRACE_COLORS.pending}>응답 대기 {counts.pending}</span>}
        </div>
        {perModel.length > 1 && (
          <ul className="space-y-1 text-[11px] text-[#bed8c9]" aria-label="모델별 요청 처리 현황">
            {perModel.map((row) => (
              <li key={row.model} className="flex flex-wrap gap-x-2">
                <code className="break-all">{row.model}</code>
                <span>실행 {row.applied} · 거절 {row.rejected} · 오류 {row.error} · 취소 {row.cancelled} · 대기 {row.pending}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="text-[11px] leading-relaxed text-[#94afa0]">보관 중인 최근 100건 기준이며 보정 재요청도 별도로 셉니다. 실행은 검증을 통과해 반영됐다는 뜻이며, 내용의 품질 평가는 아닙니다.</p>
      </div>
      <div className="space-y-2">
        {traces.length === 0 ? <p className="py-2 text-center text-xs text-[#8ca798]">아직 모델 요청이 없습니다. 요청할 때마다 입력, 응답 원문과 실행 결과가 여기에 기록됩니다.</p> : [...traces].reverse().map((trace) => <TraceEntry key={trace.id} trace={trace} />)}
      </div>
    </div>
  );
}
