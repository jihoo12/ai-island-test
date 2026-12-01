#!/usr/bin/env python3
"""Local web UI that streams the swarm's conversation as Server-Sent Events."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import queue
from secrets import token_urlsafe
import sys
from threading import Event, Lock, Thread
from urllib.parse import urlparse

MAX_QUESTION = 4000
MAX_BODY = 64 * 1024

ROLE_LABELS = {"final": "종합자"}


class QueueTranscript:
    """Forward structured agent events to the SSE writer."""

    def __init__(self, events):
        self.events = events

    def event(self, event):
        if event.get("type") == "delta" and not event.get("text"):
            return
        self.events.put(event)


HTML = """<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Ollama Swarm</title>
<style>
  :root {
    --bg: #0d0f14;
    --panel: #161a22;
    --panel-2: #12151c;
    --border: #262c39;
    --text: #e8ebf2;
    --muted: #8b93a7;
    --accent: #ff8a3d;
    --accent-soft: rgba(255, 138, 61, .14);
    --cyan: #64d2ff;
    --red: #ff6b6b;
  }
  * { box-sizing: border-box; }
  html, body { margin: 0; }
  body {
    min-height: 100vh;
    background:
      radial-gradient(1100px 520px at 12% -10%, rgba(255, 138, 61, .10), transparent 60%),
      radial-gradient(900px 480px at 96% 0%, rgba(100, 210, 255, .07), transparent 55%),
      var(--bg);
    color: var(--text);
    font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto,
      "Noto Sans KR", "Apple SD Gothic Neo", sans-serif;
    line-height: 1.5;
  }
  .wrap { max-width: 1180px; margin: 0 auto; padding: 28px 20px 64px; }
  header.top {
    display: flex; align-items: center; justify-content: space-between;
    gap: 16px; flex-wrap: wrap; margin-bottom: 22px;
  }
  .brand { display: flex; align-items: baseline; gap: 10px; }
  .brand .mark {
    font-size: 22px; color: var(--accent);
    filter: drop-shadow(0 0 10px rgba(255, 138, 61, .45));
  }
  .brand h1 { font-size: 20px; margin: 0; letter-spacing: -.01em; font-weight: 650; }
  .brand .sub { color: var(--muted); font-size: 13px; }
  .facts { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .pill {
    border: 1px solid var(--border); background: var(--panel);
    color: var(--muted); font-size: 12px; padding: 5px 10px;
    border-radius: 999px; white-space: nowrap;
  }
  .pill strong { color: var(--text); font-weight: 600; }
  .pill.accent { color: var(--accent); border-color: rgba(255, 138, 61, .35); background: var(--accent-soft); }

  .composer {
    background: linear-gradient(180deg, rgba(255, 255, 255, .025), transparent), var(--panel);
    border: 1px solid var(--border); border-radius: 16px;
    padding: 14px; box-shadow: 0 18px 50px -30px rgba(0, 0, 0, .9);
  }
  .composer form { display: flex; flex-direction: column; gap: 10px; }
  textarea#question {
    width: 100%; resize: vertical; min-height: 64px; max-height: 220px;
    background: var(--panel-2); color: var(--text);
    border: 1px solid var(--border); border-radius: 12px;
    padding: 12px 14px; font: inherit; font-size: 15px;
    outline: none; transition: border-color .15s, box-shadow .15s;
  }
  textarea#question:focus {
    border-color: rgba(255, 138, 61, .6);
    box-shadow: 0 0 0 3px rgba(255, 138, 61, .12);
  }
  textarea#question::placeholder { color: #667089; }
  .composer-foot {
    display: flex; align-items: center; justify-content: space-between;
    gap: 12px; flex-wrap: wrap;
  }
  .examples { display: flex; gap: 8px; flex-wrap: wrap; }
  .chip {
    background: transparent; color: var(--muted);
    border: 1px dashed var(--border); border-radius: 999px;
    padding: 5px 11px; font: inherit; font-size: 12px; cursor: pointer;
    transition: color .15s, border-color .15s, background .15s;
  }
  .chip:hover { color: var(--text); border-color: #3a4356; background: rgba(255, 255, 255, .03); }
  .actions { display: flex; gap: 8px; margin-left: auto; }
  button.action {
    font: inherit; font-size: 14px; font-weight: 600; cursor: pointer;
    border-radius: 10px; padding: 9px 18px; border: 1px solid transparent;
    transition: transform .05s, filter .15s, opacity .15s;
  }
  button.action:active { transform: translateY(1px); }
  button.primary {
    color: #1a1208;
    background: linear-gradient(180deg, #ffa768, var(--accent));
    box-shadow: 0 8px 22px -12px rgba(255, 138, 61, .9);
  }
  button.primary:hover { filter: brightness(1.06); }
  button.ghost {
    color: var(--muted); background: transparent; border-color: var(--border);
  }
  button.ghost:hover { color: var(--text); border-color: #3a4356; }
  button.action[disabled] { opacity: .55; cursor: not-allowed; filter: none; }
  .kbd-hint { color: #667089; font-size: 12px; }

  .error {
    margin-top: 16px; padding: 11px 14px; border-radius: 12px;
    border: 1px solid rgba(255, 107, 107, .4);
    background: rgba(255, 107, 107, .09); color: #ffb3b3; font-size: 14px;
  }
  .asked {
    margin: 22px 0 4px; padding-left: 12px;
    border-left: 3px solid var(--accent); color: #cfd5e3; font-size: 14px;
  }
  .asked .label { color: var(--muted); font-size: 12px; display: block; margin-bottom: 2px; }
  .swarm-status {
    margin-top: 14px; color: var(--muted); font-size: 13px;
    display: flex; flex-direction: column; gap: 2px;
  }

  .board {
    margin-top: 18px; display: grid; gap: 14px;
    grid-template-columns: repeat(auto-fit, minmax(290px, 1fr));
  }
  .card {
    background: linear-gradient(180deg, #191d26, #151820);
    border: 1px solid var(--border); border-radius: 14px;
    padding: 13px 15px 12px; display: flex; flex-direction: column; gap: 9px;
    min-height: 132px; transition: border-color .2s, box-shadow .2s;
  }
  .card[data-state="writing"] {
    border-color: rgba(255, 138, 61, .5);
    box-shadow: 0 12px 34px -22px rgba(255, 138, 61, .85);
  }
  .card[data-state="done"] { border-color: rgba(100, 210, 255, .24); }
  .card[data-state="voting"], .card[data-state="voted"] {
    border-color: rgba(167, 139, 250, .38);
  }
  .card[data-state="failed"] { border-color: rgba(255, 107, 107, .4); }
  .card > header { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .card .name { font-size: 14px; font-weight: 650; letter-spacing: -.01em; }
  .card .name .temp {
    margin-left: 7px; font-size: 10.5px; font-weight: 500; color: #8b93a7;
    border: 1px solid var(--border); border-radius: 999px; padding: 1px 7px;
    vertical-align: 1px;
  }
  .card .state {
    display: inline-flex; align-items: center; gap: 6px;
    font-size: 11.5px; color: var(--muted); white-space: nowrap;
  }
  .card .state::before {
    content: ""; width: 6px; height: 6px; border-radius: 50%;
    background: #4a5468;
  }
  .card[data-state="writing"] .state { color: var(--accent); }
  .card[data-state="writing"] .state::before {
    background: var(--accent); animation: pulse 1.1s ease-in-out infinite;
  }
  .card[data-state="done"] .state { color: var(--cyan); }
  .card[data-state="done"] .state::before { background: var(--cyan); }
  .card[data-state="voting"] .state { color: #c4b5fd; }
  .card[data-state="voting"] .state::before {
    background: #c4b5fd; animation: pulse 1.1s ease-in-out infinite;
  }
  .card[data-state="voted"] .state { color: #c4b5fd; }
  .card[data-state="voted"] .state::before { background: #c4b5fd; }
  .card[data-state="failed"] .state { color: var(--red); }
  .card[data-state="failed"] .state::before { background: var(--red); }
  @keyframes pulse {
    0%, 100% { opacity: 1; transform: scale(1); }
    50% { opacity: .35; transform: scale(.75); }
  }
  .status { color: var(--muted); font-size: 12.5px; font-style: italic; }
  .answer {
    margin: 0; white-space: pre-wrap; word-break: break-word;
    font: inherit; font-size: 14.5px; line-height: 1.62;
    max-height: 320px; overflow-y: auto; padding-right: 2px;
  }
  .answer:empty::after {
    content: "…"; color: #4a5468;
  }
  .think { border-top: 1px dashed var(--border); padding-top: 8px; }
  .think summary {
    cursor: pointer; color: var(--muted); font-size: 12px;
    list-style: none; user-select: none;
  }
  .think summary::-webkit-details-marker { display: none; }
  .think summary::before { content: "▸ "; color: #667089; }
  .think[open] summary::before { content: "▾ "; }
  .think pre {
    margin: 7px 0 0; white-space: pre-wrap; word-break: break-word;
    color: #9aa3b8; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 12px; line-height: 1.55; max-height: 190px; overflow-y: auto;
  }
  .foot { color: #667089; font-size: 11.5px; display: flex; gap: 8px; flex-wrap: wrap; }
  .vote-note {
    color: #aab2c6; font-size: 12px; line-height: 1.45;
    border-left: 2px solid rgba(167, 139, 250, .55);
    padding-left: 9px; margin-top: 2px;
  }
  .vote-note strong { color: #c4b5fd; font-weight: 600; }
  .vote-note.miss { border-left-color: rgba(255, 107, 107, .5); }
  .vote-note .why { color: #7f879b; }

  .vote-board {
    background: var(--panel); border: 1px solid var(--border);
    border-radius: 14px; padding: 15px 17px;
    display: flex; flex-direction: column; gap: 11px;
  }
  .vote-row {
    display: grid; grid-template-columns: minmax(120px, 1.1fr) 2.2fr auto;
    gap: 14px; align-items: center; font-size: 13px;
  }
  .vote-row .who {
    color: var(--text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  }
  .vote-row .who .id { color: var(--muted); font-size: 11.5px; margin-left: 7px; }
  .vote-bar { height: 8px; border-radius: 999px; background: #20242e; overflow: hidden; }
  .vote-bar span {
    display: block; height: 100%; width: 0; border-radius: 999px;
    background: linear-gradient(90deg, #5b6b8c, #8b93a7);
    transition: width .45s cubic-bezier(.2, .8, .2, 1);
  }
  .vote-row .count {
    color: var(--muted); font-variant-numeric: tabular-nums;
    min-width: 46px; text-align: right;
  }
  .vote-row.winner .who { color: var(--accent); font-weight: 650; }
  .vote-row.winner .vote-bar span { background: linear-gradient(90deg, #ff8a3d, #ffb27a); }
  .vote-row.winner .count { color: var(--accent); font-weight: 600; }

  .final-section { margin-top: 26px; }
  .section-head {
    display: flex; align-items: center; gap: 10px; margin-bottom: 12px;
  }
  .section-head h2 { font-size: 15px; margin: 0; font-weight: 650; }
  .section-head .line { flex: 1; height: 1px; background: var(--border); }
  .card.final {
    border-color: rgba(255, 138, 61, .38);
    background:
      linear-gradient(180deg, rgba(255, 138, 61, .07), transparent 45%),
      linear-gradient(180deg, #1c2029, #161922);
    padding: 18px 20px;
  }
  .card.final[data-state="writing"] {
    border-color: rgba(255, 138, 61, .65);
    box-shadow: 0 18px 50px -30px rgba(255, 138, 61, .9);
  }
  .card.final .answer { font-size: 15.5px; max-height: 560px; }
  .card.final > header .name { font-size: 15px; }
  .copy {
    background: transparent; color: var(--muted); border: 1px solid var(--border);
    border-radius: 8px; padding: 4px 9px; font: inherit; font-size: 11.5px;
    cursor: pointer;
  }
  .copy:hover { color: var(--text); border-color: #3a4356; }

  .hint { margin-top: 28px; color: #5f6880; font-size: 12px; text-align: center; }
  .sr-only {
    position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
    overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0;
  }
  @media (max-width: 640px) {
    .wrap { padding: 20px 14px 48px; }
    .actions { width: 100%; }
    .actions .action { flex: 1; }
    .brand .sub { display: none; }
    .vote-row { grid-template-columns: 1fr auto; }
    .vote-row .vote-bar { grid-column: 1 / -1; grid-row: 2; }
  }
</style>
</head>
<body>
<div class="wrap">
  <header class="top">
    <div class="brand">
      <span class="mark" aria-hidden="true">◍</span>
      <h1>Ollama Swarm</h1>
      <a href="/island">폭풍 전의 섬 →</a> · <a href="/sandbox">자유 모드 →</a>
      <span class="sub">여러 에이전트의 답변을 실시간으로 지켜보세요</span>
    </div>
    <div class="facts">
      <span class="pill">모델 <strong id="fact-model">…</strong></span>
      <span class="pill">답변자 <strong id="fact-workers">–</strong>명</span>
      <span class="pill accent" id="fact-think" hidden>thinking</span>
    </div>
  </header>

  <section class="composer">
    <form id="ask-form">
      <label class="sr-only" for="question">질문</label>
      <textarea id="question" maxlength="4000" rows="2"
        placeholder="스웜에게 질문하세요. 예: ext4와 Btrfs의 차이를 초보자에게 설명해줘."></textarea>
      <div class="composer-foot">
        <div class="examples" id="examples">
          <button type="button" class="chip">ext4와 Btrfs의 차이를 초보자에게 설명해줘.</button>
          <button type="button" class="chip">스냅샷과 백업은 어떻게 달라?</button>
          <button type="button" class="chip">파이썬에서 리스트와 튜플은 언제 각각 써?</button>
        </div>
        <div class="actions">
          <button type="button" class="action ghost" id="stop" hidden>중단</button>
          <button type="submit" class="action primary" id="send">질문하기</button>
        </div>
      </div>
    </form>
  </section>

  <div class="error" id="error" role="alert" hidden></div>
  <div class="asked" id="asked" hidden><span class="label">질문</span><span id="asked-text"></span></div>
  <div class="swarm-status" id="swarm-status" hidden></div>
  <section class="board" id="board" aria-live="polite"></section>

  <section class="final-section" id="vote-section" hidden>
    <div class="section-head">
      <h2>투표 결과</h2><div class="line"></div>
      <span class="pill" id="vote-summary"></span>
    </div>
    <div class="vote-board" id="vote-board"></div>
  </section>

  <section class="final-section" id="final-section" hidden>
    <div class="section-head"><h2>종합 답변</h2><div class="line"></div></div>
    <article class="card final" id="final-card" hidden>
      <header>
        <span class="name">종합자</span>
        <span style="display:flex;align-items:center;gap:10px">
          <button type="button" class="copy" id="copy-final" hidden>복사</button>
          <span class="state">대기 중</span>
        </span>
      </header>
      <div class="status" hidden></div>
      <details class="think" hidden><summary>추론 과정</summary><pre></pre></details>
      <pre class="answer"></pre>
      <footer class="foot"></footer>
    </article>
  </section>

  <p class="hint">
    답변자들이 각자 답한 뒤 서로의 답변에 투표하고, 가장 많은 표를 받은 답변이 최종 답변이 됩니다.
    모두 로컬 Ollama에서 실행되며, 같은 답을 여러 번 받아도 정답이라는 뜻은 아니에요.
  </p>
</div>

<script>
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const form = $("ask-form");
  const input = $("question");
  const sendButton = $("send");
  const stopButton = $("stop");
  const errorBox = $("error");
  const askedBox = $("asked");
  const askedText = $("asked-text");
  const swarmStatus = $("swarm-status");
  const board = $("board");
  const finalSection = $("final-section");
  const finalCard = $("final-card");
  const copyFinal = $("copy-final");
  const voteSection = $("vote-section");
  const voteBoard = $("vote-board");
  const voteSummary = $("vote-summary");

  let info = { labels: {} };
  let cards = new Map();
  let running = false;
  let controller = null;

  bindCard(finalCard);

  const labelFor = (name) => (info.labels && info.labels[name]) || name;

  function setBusy(busy) {
    running = busy;
    sendButton.disabled = busy;
    sendButton.textContent = busy ? "생성 중…" : "질문하기";
    stopButton.hidden = !busy;
  }

  function showError(message) {
    errorBox.textContent = message;
    errorBox.hidden = false;
  }

  function clearError() {
    errorBox.hidden = true;
    errorBox.textContent = "";
  }

  function setState(card, state, text) {
    card.dataset.state = state;
    card.querySelector(":scope > header .state").textContent = text;
  }

  function cardStatus(card) {
    return card.querySelector(":scope > .status");
  }

  function nearBottom(el) {
    return el.scrollHeight - el.scrollTop - el.clientHeight < 90;
  }

  function createCard(name, isFinal) {
    const card = document.createElement("article");
    card.className = "card" + (isFinal ? " final" : "");
    card.dataset.state = "idle";

    const head = document.createElement("header");
    const nameEl = document.createElement("span");
    nameEl.className = "name";
    nameEl.textContent = labelFor(name);
    const temperature = info.temperatures && info.temperatures[name];
    if (temperature !== undefined) {
      const badge = document.createElement("span");
      badge.className = "temp";
      badge.textContent = `temp ${temperature}`;
      badge.title = `temperature ${temperature}`;
      nameEl.append(badge);
    }
    const state = document.createElement("span");
    state.className = "state";
    state.textContent = "대기 중";
    head.append(nameEl, state);

    const status = document.createElement("div");
    status.className = "status";
    status.hidden = true;

    const think = document.createElement("details");
    think.className = "think";
    think.hidden = true;
    const summary = document.createElement("summary");
    summary.textContent = "추론 과정";
    const thinkPre = document.createElement("pre");
    think.append(summary, thinkPre);

    const answer = document.createElement("pre");
    answer.className = "answer";

    const foot = document.createElement("footer");
    foot.className = "foot";

    card.append(head, status, think, answer, foot);
    return bindCard(card);
  }

  function bindCard(card) {
    card._answer = card.querySelector(":scope > .answer");
    card._think = card.querySelector(":scope > .think");
    card._thinkPre = card.querySelector(":scope > .think pre");
    card._foot = card.querySelector(":scope > .foot");
    return card;
  }

  function ensureCard(name) {
    if (name === "final") {
      finalSection.hidden = false;
      finalCard.hidden = false;
      return finalCard;
    }
    if (!cards.has(name)) {
      const card = createCard(name, false);
      cards.set(name, card);
      board.append(card);
    }
    return cards.get(name);
  }

  function resetView() {
    cards = new Map();
    board.replaceChildren();
    voteSection.hidden = true;
    voteBoard.replaceChildren();
    voteSummary.textContent = "";
    finalSection.hidden = true;
    finalCard.hidden = true;
    finalCard.dataset.state = "idle";
    finalCard.querySelector(":scope > header .state").textContent = "대기 중";
    finalCard._answer.textContent = "";
    finalCard._think.hidden = true;
    finalCard._think.open = false;
    finalCard._thinkPre.textContent = "";
    finalCard._foot.textContent = "";
    finalCard.querySelector(":scope > .status").hidden = true;
    finalCard.querySelector(":scope > .status").textContent = "";
    copyFinal.hidden = true;
    copyFinal.textContent = "복사";
    askedBox.hidden = true;
    swarmStatus.hidden = true;
    swarmStatus.replaceChildren();
  }

  function statusLine(text) {
    const row = document.createElement("div");
    row.textContent = text;
    swarmStatus.append(row);
    swarmStatus.hidden = false;
  }

  function addVoteNote(card, event) {
    const note = document.createElement("div");
    note.className = "vote-note";
    const strong = document.createElement("strong");
    if (event.candidate === null || event.candidate === undefined) {
      note.classList.add("miss");
      strong.textContent = "기권";
    } else {
      strong.textContent = `→ ${labelFor(event.candidate_label) || `답변 ${event.candidate}`}`;
    }
    note.append(strong);
    if (event.reason) {
      const why = document.createElement("span");
      why.className = "why";
      why.textContent = ` · ${event.reason}`;
      note.append(why);
    }
    card.append(note);
  }

  function renderTally(event) {
    voteBoard.replaceChildren();
    const counts = event.counts || [];
    const max = Math.max(1, ...counts.map((row) => row.votes));
    for (const row of counts) {
      const line = document.createElement("div");
      line.className = "vote-row";
      if (row.votes > 0 && row.votes === max) line.classList.add("winner");

      const who = document.createElement("span");
      who.className = "who";
      who.textContent = labelFor(row.role);
      const id = document.createElement("span");
      id.className = "id";
      id.textContent = `답변 ${row.id}`;
      who.append(id);

      const bar = document.createElement("div");
      bar.className = "vote-bar";
      const fill = document.createElement("span");
      bar.append(fill);

      const count = document.createElement("span");
      count.className = "count";
      count.textContent = `${row.votes}표`;

      line.append(who, bar, count);
      voteBoard.append(line);
      requestAnimationFrame(() => {
        fill.style.width = `${Math.round((row.votes / max) * 100)}%`;
      });
    }

    if (!event.counted) voteSummary.textContent = "유효표 없음 · 첫 답변 선택";
    else if (event.tie) voteSummary.textContent = `동률 · ${event.counted}표 · 첫 답변 선택`;
    else voteSummary.textContent = `${event.counted}표`;
    voteSection.hidden = false;
  }

  function handle(event) {
    switch (event.type) {
      case "meta": {
        if (event.labels) info = { ...info, labels: event.labels, roles: event.roles };
        if (event.temperatures) info = { ...info, temperatures: event.temperatures };
        if (event.model) $("fact-model").textContent = event.model;
        if (event.roles) {
          $("fact-workers").textContent = event.roles.length;
          for (const name of event.roles) ensureCard(name);
        }
        break;
      }
      case "question": {
        askedText.textContent = event.text;
        askedBox.hidden = false;
        break;
      }
      case "prompt": {
        const card = ensureCard(event.label);
        setState(card, "writing", "작성 중");
        const status = cardStatus(card);
        status.textContent = event.label === "final"
          ? "투표로 최종 답변을 고르는 중…"
          : "독립적으로 답변을 작성하는 중…";
        status.hidden = false;
        break;
      }
      case "delta": {
        const card = ensureCard(event.label);
        setState(card, "writing", "작성 중");
        if (event.kind === "thinking") {
          card._think.hidden = false;
          card._think.open = true;
          card._thinkPre.textContent += event.text;
          card._thinkPre.scrollTop = card._thinkPre.scrollHeight;
        } else {
          const stick = nearBottom(card._answer);
          card._answer.textContent += event.text;
          if (stick) card._answer.scrollTop = card._answer.scrollHeight;
        }
        break;
      }
      case "done": {
        const card = ensureCard(event.label);
        const seconds = Number(event.seconds || 0).toFixed(2);
        const reason = event.reason && event.reason !== "stop" ? ` · ${event.reason}` : "";
        setState(card, "done", "완료");
        cardStatus(card).hidden = true;
        card._foot.textContent = event.reason === "vote" ? "투표로 선택됨" : `${seconds}s${reason}`;
        if (event.label === "final") copyFinal.hidden = !finalCard._answer.textContent;
        break;
      }
      case "vote_start": {
        const card = ensureCard(event.label);
        setState(card, "voting", "투표 중");
        const status = cardStatus(card);
        status.textContent = "다른 답변과 비교하는 중…";
        status.hidden = false;
        break;
      }
      case "vote": {
        const card = ensureCard(event.label);
        setState(card, "voted", "투표 완료");
        cardStatus(card).hidden = true;
        addVoteNote(card, event);
        break;
      }
      case "tally": {
        renderTally(event);
        break;
      }
      case "note": {
        if (event.label === "swarm") statusLine(event.text);
        break;
      }
      case "complete": {
        const seconds = Number(event.seconds || 0).toFixed(2);
        if (typeof event.answer === "string" && event.answer) {
          finalCard._answer.textContent = event.answer;
          finalCard._answer.scrollTop = 0;
          copyFinal.hidden = false;
        }
        statusLine(`완료 · ${seconds}s`);
        setBusy(false);
        break;
      }
      case "error": {
        showError(event.message || "요청이 실패했어요.");
        for (const card of [...cards.values(), finalCard]) {
          if (card.dataset.state === "writing" || card.dataset.state === "voting") {
            setState(card, "failed", "실패");
          }
        }
        setBusy(false);
        break;
      }
    }
  }

  function parseChunk(buffer) {
    let index;
    while ((index = buffer.indexOf("\\n\\n")) >= 0) {
      const block = buffer.slice(0, index);
      buffer = buffer.slice(index + 2);
      for (const line of block.split("\\n")) {
        if (!line.startsWith("data:")) continue;
        try {
          handle(JSON.parse(line.slice(5).trim()));
        } catch (err) {
          console.error("Bad SSE event", line, err);
        }
      }
    }
    return buffer;
  }

  async function ask(question) {
    resetView();
    clearError();
    setBusy(true);
    controller = new AbortController();

    let response;
    try {
      response = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question }),
        signal: controller.signal,
      });
    } catch (err) {
      if (err.name !== "AbortError") showError(`서버에 연결할 수 없어요: ${err.message}`);
      setBusy(false);
      return;
    }

    if (!response.ok) {
      let message = `HTTP ${response.status}`;
      try {
        const data = await response.json();
        if (data && data.error) message = data.error;
      } catch (err) { /* ignore */ }
      showError(message);
      setBusy(false);
      return;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        buffer = parseChunk(buffer);
      }
    } catch (err) {
      if (err.name !== "AbortError") showError(`스트림이 끊겼어요: ${err.message}`);
    } finally {
      setBusy(false);
      controller = null;
    }
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const question = input.value.trim();
    if (!question || running) return;
    ask(question);
  });

  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      form.requestSubmit();
    }
  });

  stopButton.addEventListener("click", () => {
    if (!controller) return;
    for (const card of [...cards.values(), finalCard]) {
      if (card.dataset.state === "writing" || card.dataset.state === "voting") {
        setState(card, "failed", "중단됨");
      }
    }
    statusLine("중단됨");
    controller.abort();
  });

  for (const chip of document.querySelectorAll(".chip")) {
    chip.addEventListener("click", () => {
      input.value = chip.textContent;
      input.focus();
    });
  }

  copyFinal.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(finalCard._answer.textContent);
      copyFinal.textContent = "복사됨";
      setTimeout(() => { copyFinal.textContent = "복사"; }, 1400);
    } catch (err) {
      showError("클립보드에 복사하지 못했어요.");
    }
  });

  fetch("/api/info")
    .then((response) => response.json())
    .then((data) => {
      info = data;
      $("fact-model").textContent = data.model;
      $("fact-workers").textContent = data.workers;
      $("fact-think").hidden = !data.think;
    })
    .catch(() => { /* header stays as a placeholder */ });
})();
</script>
</body>
</html>
"""


def serve(args, ask_swarm, answerer_temperatures, play_island, play_sandbox):
    """Serve the local UI and stream model and game events."""
    from sandbox import World
    worlds = {}
    worlds_lock = Lock()
    sandbox_html = Path(__file__).with_name("sandbox.html").read_bytes()
    island_html = Path(__file__).with_name("island.html").read_bytes()
    used_roles = [f"answerer {index}" for index in range(1, args.workers + 1)]
    labels = {role: f"답변자 {index}" for index, role in enumerate(used_roles, start=1)}
    labels.update(ROLE_LABELS)
    temperatures = dict(zip(used_roles, answerer_temperatures(len(used_roles))))

    def info_payload():
        return {
            "model": args.model,
            "workers": len(used_roles),
            "think": bool(args.think),
            "roles": used_roles,
            "labels": labels,
            "temperatures": temperatures,
        }

    class Handler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def log_message(self, *format):
            pass

        def send_body(self, status, body, content_type):
            self.send_response(status)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("Connection", "close")
            self.end_headers()
            self.wfile.write(body)
            self.close_connection = True

        def send_json(self, status, payload):
            self.send_body(
                status, json.dumps(payload, ensure_ascii=False).encode(),
                "application/json; charset=utf-8",
            )

        def do_GET(self):
            path = urlparse(self.path).path
            if path in ("/", "/index.html"):
                self.send_body(200, HTML.encode(), "text/html; charset=utf-8")
            elif path == "/island":
                self.send_body(200, island_html, "text/html; charset=utf-8")
            elif path == "/sandbox":
                self.send_body(200, sandbox_html, "text/html; charset=utf-8")
            elif path == "/api/info":
                self.send_json(200, info_payload())
            elif path == "/favicon.ico":
                self.send_body(204, b"", "image/x-icon")
            else:
                self.send_json(404, {"error": "Not found"})

        def do_POST(self):
            path = urlparse(self.path).path
            if path not in ("/api/ask", "/api/island", "/api/sandbox"):
                self.send_json(404, {"error": "Not found"})
                return
            if path in ("/api/island", "/api/sandbox") and self.headers.get_content_type() != "application/json":
                self.send_json(415, {"error": "Expected application/json"})
                return
            try:
                length = int(self.headers.get("Content-Length") or 0)
            except ValueError:
                self.send_json(400, {"error": "Invalid Content-Length"})
                return
            if length <= 0 or length > MAX_BODY:
                self.send_json(400, {"error": "Expected a JSON body under 64 KB"})
                return
            try:
                payload = json.loads(self.rfile.read(length))
            except (ValueError, UnicodeError):
                self.send_json(400, {"error": "Invalid JSON body"})
                return
            if path == "/api/sandbox":
                self.start_sandbox(payload)
                return
            if path == "/api/island":
                if not isinstance(payload, dict):
                    self.send_json(400, {"error": "Expected an object"})
                    return
                seed, policy = payload.get("seed", 42), payload.get("policy", "model")
                if type(seed) is not int or not 0 <= seed <= 2147483647:
                    self.send_json(400, {"error": "Seed must be an integer from 0 to 2147483647"})
                    return
                if policy not in ("model", "random"):
                    self.send_json(400, {"error": "Unknown island policy"})
                    return
                hints = payload.get("hints", False)
                if type(hints) is not bool or (hints and policy != "model"):
                    self.send_json(400, {"error": "Hints must be a boolean and require model policy"})
                    return
                self.stream_island(policy, seed, hints)
                return
            question = payload.get("question") if isinstance(payload, dict) else None
            if not isinstance(question, str) or not question.strip():
                self.send_json(400, {"error": "Question is required"})
                return
            question = question.strip()
            if len(question) > MAX_QUESTION:
                self.send_json(400, {"error": f"Question must be under {MAX_QUESTION} characters"})
                return
            self.stream_ask(question)

        def start_sandbox(self, payload):
            if not isinstance(payload, dict):
                self.send_json(400, {"error": "Expected an object"})
                return
            world_id = payload.get("world")
            seed = payload.get("seed", 42)
            if type(seed) is not int or not 0 <= seed <= 2147483647:
                self.send_json(400, {"error": "Seed must be an integer from 0 to 2147483647"})
                return
            if world_id is not None and (not isinstance(world_id, str) or len(world_id) > 64):
                self.send_json(400, {"error": "Invalid world ID"})
                return
            # Keep a bounded set of in-memory worlds. A busy world cannot be evicted.
            error = None
            with worlds_lock:
                if world_id is None:
                    if len(worlds) >= 24:
                        idle = next((key for key, (_, lock) in worlds.items() if not lock.locked()), None)
                        if idle is None:
                            error = (503, "Too many active worlds")
                        else:
                            del worlds[idle]
                    if error is None:
                        world_id = token_urlsafe(18)
                        worlds[world_id] = (World(seed), Lock())
                if error is None:
                    if world_id not in worlds:
                        error = (404, "World expired; start a new island")
                    else:
                        world, busy = worlds[world_id]
                        if not busy.acquire(blocking=False):
                            error = (409, "The previous observation is still stopping. Try again shortly.")
                        else:
                            worlds[world_id] = worlds.pop(world_id)
            if error:
                self.send_json(error[0], {"error": error[1]})
                return

            def run(events, cancelled):
                events.put({"type": "sandbox_session", "world": world_id, "model": args.model})
                play_sandbox(args, world, events.put, cancelled.is_set)

            self.stream_events(run, on_close=busy.release)

        def stream_ask(self, question):
            def run(events, cancelled):
                events.put({"type": "meta", **info_payload()})
                report = ask_swarm(args, question, QueueTranscript(events))
                events.put({
                    "type": "complete",
                    "seconds": report["seconds"],
                    "answer": report["final"]["output"],
                })

            self.stream_events(run)

        def stream_island(self, policy, seed, hints):
            self.stream_events(lambda events, cancelled: play_island(
                args, policy, seed, events.put, cancelled.is_set, hints=hints,
            ))

        def stream_events(self, run, on_close=lambda: None):
            events = queue.Queue()
            cancelled = Event()

            def work():
                try:
                    run(events, cancelled)
                except Exception as exc:  # The stream is the only error channel left.
                    events.put({"type": "error", "message": str(exc)})
                    print(f"web: {exc}", file=sys.stderr, flush=True)
                finally:
                    on_close()
                    events.put(None)

            try:
                self.send_response(200)
                self.send_header("Content-Type", "text/event-stream; charset=utf-8")
                self.send_header("Cache-Control", "no-cache")
                self.send_header("X-Accel-Buffering", "no")
                self.send_header("Connection", "close")
                self.end_headers()
                self.close_connection = True

                Thread(target=work, daemon=True).start()
            except BaseException:
                on_close()
                raise
            try:
                self.wfile.write(b": connected\n\n")
                self.wfile.flush()
                while True:
                    try:
                        event = events.get(timeout=1)
                    except queue.Empty:
                        self.wfile.write(b": heartbeat\n\n")
                    else:
                        if event is None:
                            break
                        data = json.dumps(event, ensure_ascii=False)
                        self.wfile.write(f"data: {data}\n\n".encode())
                    self.wfile.flush()
            except (BrokenPipeError, ConnectionResetError):
                pass
            finally:
                cancelled.set()

    server = ThreadingHTTPServer((args.bind, args.port), Handler)
    server.daemon_threads = True
    print(f"Swarm web UI: http://{args.bind}:{server.server_port}", flush=True)
    print("Press Ctrl+C to stop.", flush=True)
    try:
        server.serve_forever()
    finally:
        server.server_close()
