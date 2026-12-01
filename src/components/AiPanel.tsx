import { useEffect, useState } from 'react';
import { Download, Save } from 'lucide-react';
import type { AiRuntimeStatus, AiSettings, AiTrace } from '../types/ai';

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
  return (
    <details className="rounded-xl border border-white/10 bg-[#14201b] px-3 py-2">
      <summary className="cursor-pointer text-xs text-[#dbe9e1]">
        <span className="ml-1 font-mono-num text-[#8aa99a]">{time}</span>
        <span className="ml-2 font-semibold">{trace.resident}</span>
        <span className={`ml-2 font-medium ${TRACE_COLORS[trace.status]}`}>{TRACE_LABELS[trace.status]}</span>
        {trace.decision && <span className="ml-2 font-mono text-[#adc9bb]">{trace.decision.action}</span>}
        {trace.durationMs !== undefined && <span className="ml-2 text-[#9bb5a7]">{(trace.durationMs / 1000).toFixed(1)}초</span>}
      </summary>
      <div className="mt-2 space-y-2 text-xs text-[#c8dbd0]">
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[#94afa0]">
          <span>모델: {trace.model}</span>
          {trace.promptTokens !== undefined && <span>입력 {trace.promptTokens} 토큰</span>}
          {trace.outputTokens !== undefined && <span>출력 {trace.outputTokens} 토큰</span>}
          <span className="break-all">요청: {trace.id}</span>
        </div>
        <div className={`rounded-lg bg-black/20 px-2.5 py-2 ${TRACE_COLORS[trace.status]}`}>
          <span className="font-semibold">{trace.status === 'applied' ? '실제 실행 결과' : '처리 결과'}: </span>
          {trace.result || (trace.status === 'pending' ? 'Ollama 응답을 기다리고 있습니다.' : TRACE_LABELS[trace.status])}
        </div>
        {trace.decision && (
          <details>
            <summary className="cursor-pointer">{trace.status === 'applied' ? '실행한 모델 결정' : '모델이 제안한 결정'}</summary>
            <pre className={codeClass}>{JSON.stringify(trace.decision, null, 2)}</pre>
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
  const [endpoint, setEndpoint] = useState(settings.endpoint);
  const [timeoutSeconds, setTimeoutSeconds] = useState(String(settings.timeoutMs / 1000));
  const busy = status.phase === 'thinking';
  useEffect(() => {
    setModel(settings.model);
    setEndpoint(settings.endpoint);
    setTimeoutSeconds(String(settings.timeoutMs / 1000));
  }, [settings.model, settings.endpoint, settings.timeoutMs]);

  const timeout = Number(timeoutSeconds);
  const valid = Boolean(model.trim() && endpoint.trim() && Number.isFinite(timeout) && timeout >= 5 && timeout <= 180);
  const changed = model.trim() !== settings.model || endpoint.trim() !== settings.endpoint || timeout * 1000 !== settings.timeoutMs;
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
          onChangeSettings({ model: model.trim(), endpoint: endpoint.trim(), timeoutMs: timeout * 1000 });
        }}
      >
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
        <p className="text-[11px] leading-relaxed text-[#9bb3a6]">세 주민은 같은 모델을 사용하며 각자 기억을 유지합니다. 추론 요청은 순서대로 실행되고, 응답을 검증한 뒤 세계에 적용합니다. 설정을 저장하면 관찰과 대기 중인 요청이 정지됩니다.</p>
      </form>

      <details className="rounded-xl border border-white/10 bg-[#0d1611] px-3 py-2" open={traces.length === 0 || status.phase === 'error'}>
        <summary className="cursor-pointer text-xs font-medium text-[#cde6d8]">로컬 Ollama 실행 안내</summary>
        <div className="mt-2 space-y-1.5 text-[11px] leading-relaxed text-[#a9c5b5]">
          <p>앱 개발 서버를 실행하는 컴퓨터에서 모델을 내려받고 Ollama 서버를 실행하세요. Ollama가 이미 실행 중이면 다시 시작할 필요가 없습니다.</p>
          <pre className="overflow-auto rounded-lg bg-black/25 px-2.5 py-2 font-mono text-[#d6ecde]">{'ollama pull qwen3:0.6b\nollama serve'}</pre>
          <p>기본 주소 <code>/ollama/api/chat</code>은 개발 서버의 로컬 Ollama 프록시를 사용합니다. 준비되면 자율 관찰 탭의 <strong>관찰 시작</strong> 또는 <strong>모델 1회</strong>를 누르세요.</p>
          <p>연결 실패나 잘못된 답변은 기록에 표시됩니다. 실패한 결정을 대신 만들어 실행하지 않습니다.</p>
        </div>
      </details>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2">
        <span className="text-xs font-semibold text-[#cbe4d6]">추론 기록 · 보관 {traces.length}건</span>
        <button type="button" onClick={exportTraces} disabled={traces.length === 0} className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-2.5 py-1 text-[11px] text-[#bed8c9] hover:bg-white/5 disabled:opacity-40">
          <Download className="h-3.5 w-3.5" /> JSON 내보내기
        </button>
      </div>
      <div className="space-y-2">
        {traces.length === 0 ? <p className="py-2 text-center text-xs text-[#8ca798]">아직 모델 요청이 없습니다. 요청할 때마다 입력, 응답 원문과 실행 결과가 여기에 기록됩니다.</p> : [...traces].reverse().map((trace) => <TraceEntry key={trace.id} trace={trace} />)}
      </div>
    </div>
  );
}
