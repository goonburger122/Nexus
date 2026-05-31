/**
 * ST Nexus — Advanced SillyTavern Extension
 * Features: Story Stats · Session Timer · Lorebook Viewer · Message Inspector
 *           Quick Settings · Response Length Graph
 */

import { extension_settings, getContext } from '../../../extensions.js';
import { eventSource, event_types, saveSettingsDebounced } from '../../../../script.js';
import { world_info, selected_world_info } from '../../../../scripts/world-info.js';

// ══════════════════════════════════════════════════════════════════
//  Constants & State
// ══════════════════════════════════════════════════════════════════

const MODULE = 'st-nexus';
const MAX_GRAPH_POINTS = 50;

const state = {
    // Story Stats
    stats: { words: 0, chars: 0, msgs: 0, aiMsgs: 0, userMsgs: 0, tokens: 0 },

    // Session Timer
    sessionStart: Date.now(),
    timerPaused: false,
    timerOffset: 0,
    timerInterval: null,

    // Response Length Graph
    graphPoints: [],      // [{words, tokens, idx}]
    graphVisible: false,

    // Lorebook
    lbFilter: '',
    lbBook: '',

    // Message Inspector
    inspectedMsgId: null,

    // Active tab
    activeTab: 'stats',
};

// ══════════════════════════════════════════════════════════════════
//  Initialise
// ══════════════════════════════════════════════════════════════════

jQuery(async () => {
    injectUI();
    registerEvents();
    startTimer();
    recomputeStats();

    // Make all existing chat messages inspectable
    makeMessagesInspectable();

    console.log(`[${MODULE}] loaded ✓`);
});

// ══════════════════════════════════════════════════════════════════
//  UI — Inject main drawer into Extensions panel
// ══════════════════════════════════════════════════════════════════

function injectUI() {
    const html = `
<div id="nx-drawer" class="inline-drawer">
  <!-- Header -->
  <div id="nx-header" class="inline-drawer-toggle inline-drawer-header">
    <span class="nx-header-icon">⬡</span>
    <span class="nx-header-title">ST Nexus</span>
    <span class="nx-header-pill">ADVANCED</span>
    <div class="inline-drawer-icon fa-solid fa-circle-chevron-down down nx-caret"></div>
  </div>

  <!-- Body -->
  <div id="nx-body" class="inline-drawer-content">

    <!-- Tab Bar -->
    <div id="nx-tabs">
      <div class="nx-tab nx-tab-active" data-tab="stats">
        <span class="nx-tab-icon">📊</span> Stats
      </div>
      <div class="nx-tab" data-tab="timer">
        <span class="nx-tab-icon">⏱</span> Timer
      </div>
      <div class="nx-tab" data-tab="graph">
        <span class="nx-tab-icon">📈</span> Graph
      </div>
      <div class="nx-tab" data-tab="lorebook">
        <span class="nx-tab-icon">📖</span> Lorebook
      </div>
      <div class="nx-tab" data-tab="inspector">
        <span class="nx-tab-icon">🔍</span> Inspector
      </div>
      <div class="nx-tab" data-tab="settings">
        <span class="nx-tab-icon">⚙</span> Settings
      </div>
    </div>

    <!-- Panels -->
    <div id="nx-panels">

      <!-- ── STATS ──────────────────────────────────────────── -->
      <div class="nx-panel nx-panel-active" id="nx-panel-stats">
        <div class="nx-card">
          <div class="nx-card-title">Chat Overview</div>
          <div class="nx-stats-grid">
            <div class="nx-stat-cell">
              <div class="nx-stat-val nx-accent" id="nx-s-msgs">0</div>
              <div class="nx-stat-label">Messages</div>
            </div>
            <div class="nx-stat-cell">
              <div class="nx-stat-val nx-green" id="nx-s-words">0</div>
              <div class="nx-stat-label">Words</div>
            </div>
            <div class="nx-stat-cell">
              <div class="nx-stat-val nx-pink" id="nx-s-tokens">0</div>
              <div class="nx-stat-label">Tokens</div>
            </div>
            <div class="nx-stat-cell">
              <div class="nx-stat-val" id="nx-s-chars">0</div>
              <div class="nx-stat-label">Chars</div>
            </div>
            <div class="nx-stat-cell">
              <div class="nx-stat-val nx-accent" id="nx-s-ai">0</div>
              <div class="nx-stat-label">AI msgs</div>
            </div>
            <div class="nx-stat-cell">
              <div class="nx-stat-val nx-orange" id="nx-s-user">0</div>
              <div class="nx-stat-label">Your msgs</div>
            </div>
          </div>
        </div>

        <div class="nx-card">
          <div class="nx-card-title">Averages per AI response</div>
          <div class="nx-stats-grid">
            <div class="nx-stat-cell">
              <div class="nx-stat-val" id="nx-s-avgwords">—</div>
              <div class="nx-stat-label">Avg words</div>
            </div>
            <div class="nx-stat-cell">
              <div class="nx-stat-val" id="nx-s-avgtokens">—</div>
              <div class="nx-stat-label">Avg tokens</div>
            </div>
            <div class="nx-stat-cell">
              <div class="nx-stat-val" id="nx-s-avgchars">—</div>
              <div class="nx-stat-label">Avg chars</div>
            </div>
          </div>
        </div>
      </div>

      <!-- ── TIMER ──────────────────────────────────────────── -->
      <div class="nx-panel" id="nx-panel-timer">
        <div class="nx-card">
          <div class="nx-card-title">Session Timer</div>
          <div class="nx-timer-display">
            <div>
              <div class="nx-timer-digits" id="nx-timer-display">00:00:00</div>
              <div class="nx-timer-label">Time in this session</div>
            </div>
          </div>
          <div style="display:flex;gap:8px;justify-content:center;margin-top:8px;">
            <button class="nx-timer-btn" id="nx-timer-pause">Pause</button>
            <button class="nx-timer-btn" id="nx-timer-reset">Reset</button>
          </div>
        </div>

        <div class="nx-card">
          <div class="nx-card-title">Chat Context</div>
          <div class="nx-stats-grid">
            <div class="nx-stat-cell">
              <div class="nx-stat-val nx-accent" id="nx-ctx-used">—</div>
              <div class="nx-stat-label">Ctx used</div>
            </div>
            <div class="nx-stat-cell">
              <div class="nx-stat-val" id="nx-ctx-max">—</div>
              <div class="nx-stat-label">Ctx limit</div>
            </div>
            <div class="nx-stat-cell">
              <div class="nx-stat-val nx-green" id="nx-ctx-pct">—</div>
              <div class="nx-stat-label">% used</div>
            </div>
          </div>
        </div>
      </div>

      <!-- ── GRAPH ──────────────────────────────────────────── -->
      <div class="nx-panel" id="nx-panel-graph">
        <div class="nx-card">
          <div class="nx-card-title">Response Length — last <span id="nx-graph-count">0</span> AI messages</div>
          <div class="nx-chart-wrap" id="nx-chart-wrap">
            <div class="nx-chart-empty" id="nx-chart-empty">No AI responses yet in this chat</div>
            <svg id="nx-chart-svg" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="none" viewBox="0 0 100 100" style="display:none;"></svg>
          </div>
          <div class="nx-chart-row">
            <span>Min: <b id="nx-g-min">—</b></span>
            <span>Avg: <b id="nx-g-avg">—</b></span>
            <span>Max: <b id="nx-g-max">—</b></span>
            <span>Last: <b id="nx-g-last">—</b></span>
          </div>
          <div style="margin-top:8px;display:flex;gap:8px;align-items:center;">
            <label style="font-size:10px;color:var(--nx-text-muted);text-transform:uppercase;letter-spacing:.07em;">Metric</label>
            <select id="nx-graph-metric" class="nx-lb-select" style="max-width:none;flex:1;">
              <option value="words">Word count</option>
              <option value="tokens">Token count</option>
              <option value="chars">Char count</option>
            </select>
          </div>
        </div>
      </div>

      <!-- ── LOREBOOK ───────────────────────────────────────── -->
      <div class="nx-panel" id="nx-panel-lorebook">
        <div class="nx-lb-toolbar">
          <input type="text" class="nx-lb-search" id="nx-lb-search" placeholder="Search entries…" />
          <select class="nx-lb-select" id="nx-lb-book"></select>
          <button class="nx-timer-btn" id="nx-lb-refresh" title="Refresh">↻</button>
        </div>
        <div class="nx-lb-list" id="nx-lb-list">
          <div class="nx-lb-empty">Select a lorebook above to browse entries.</div>
        </div>
      </div>

      <!-- ── INSPECTOR ──────────────────────────────────────── -->
      <div class="nx-panel" id="nx-panel-inspector">
        <div class="nx-mi-idle" id="nx-mi-idle">
          <div class="nx-mi-idle-icon">🔍</div>
          <div>Click any chat message to inspect it</div>
          <div style="font-size:10px;color:var(--nx-text-muted);">Token count · word count · char count · date</div>
        </div>
        <div class="nx-mi-data" id="nx-mi-data">
          <div class="nx-mi-who">
            <div class="nx-mi-avatar" id="nx-mi-avatar">💬</div>
            <div>
              <div class="nx-mi-name" id="nx-mi-name">—</div>
              <div style="font-size:10px;color:var(--nx-text-muted);" id="nx-mi-date">—</div>
            </div>
            <div class="nx-mi-role" id="nx-mi-role">—</div>
          </div>
          <div class="nx-mi-stats">
            <div class="nx-mi-stat">
              <div class="nx-mi-stat-label">Words</div>
              <div class="nx-mi-stat-val" id="nx-mi-words">—</div>
            </div>
            <div class="nx-mi-stat">
              <div class="nx-mi-stat-label">Tokens</div>
              <div class="nx-mi-stat-val" id="nx-mi-tokens">—</div>
            </div>
            <div class="nx-mi-stat">
              <div class="nx-mi-stat-label">Characters</div>
              <div class="nx-mi-stat-val" id="nx-mi-chars">—</div>
            </div>
            <div class="nx-mi-stat">
              <div class="nx-mi-stat-label">Message #</div>
              <div class="nx-mi-stat-val" id="nx-mi-idx">—</div>
            </div>
          </div>
          <div class="nx-mi-preview" id="nx-mi-preview"></div>
        </div>
      </div>

      <!-- ── QUICK SETTINGS ─────────────────────────────────── -->
      <div class="nx-panel" id="nx-panel-settings">
        <div class="nx-card">
          <div class="nx-card-title">Generation Params</div>
          <div class="nx-qs-row">
            <div class="nx-qs-item">
              <div class="nx-qs-header">
                <span class="nx-qs-name">Temperature</span>
                <span class="nx-qs-val" id="nx-qs-temp-val">—</span>
              </div>
              <input type="range" class="nx-slider" id="nx-qs-temp" min="0" max="2" step="0.01" value="1" />
            </div>
            <div class="nx-qs-divider"></div>
            <div class="nx-qs-item">
              <div class="nx-qs-header">
                <span class="nx-qs-name">Context Length</span>
                <span class="nx-qs-val" id="nx-qs-ctx-val">—</span>
              </div>
              <input type="range" class="nx-slider" id="nx-qs-ctx" min="512" max="32768" step="128" value="4096" />
            </div>
            <div class="nx-qs-divider"></div>
            <div class="nx-qs-item">
              <div class="nx-qs-header">
                <span class="nx-qs-name">Top P</span>
                <span class="nx-qs-val" id="nx-qs-topp-val">—</span>
              </div>
              <input type="range" class="nx-slider" id="nx-qs-topp" min="0" max="1" step="0.01" value="1" />
            </div>
            <div class="nx-qs-divider"></div>
            <div class="nx-qs-item">
              <div class="nx-qs-header">
                <span class="nx-qs-name">Top K</span>
                <span class="nx-qs-val" id="nx-qs-topk-val">—</span>
              </div>
              <input type="range" class="nx-slider" id="nx-qs-topk" min="0" max="200" step="1" value="40" />
            </div>
            <div class="nx-qs-divider"></div>
            <div class="nx-qs-item">
              <div class="nx-qs-header">
                <span class="nx-qs-name">Rep. Penalty</span>
                <span class="nx-qs-val" id="nx-qs-rep-val">—</span>
              </div>
              <input type="range" class="nx-slider" id="nx-qs-rep" min="1" max="1.5" step="0.01" value="1" />
            </div>
          </div>
        </div>
      </div>

    </div><!-- /nx-panels -->
  </div><!-- /nx-body -->
</div><!-- /nx-drawer -->
`;

    // Append into Extensions settings panel
    const $target = $('#extensions_settings2');
    if ($target.length) {
        $target.prepend(html);
    } else {
        $('#extensions_settings').prepend(html);
    }

    bindUI();
}

// ══════════════════════════════════════════════════════════════════
//  Bind UI interactions
// ══════════════════════════════════════════════════════════════════

function bindUI() {
    // Drawer toggle — works with ST's inline-drawer system
    $('#nx-header').on('click', function () {
        $('#nx-drawer').toggleClass('nx-open');
        const isOpen = $('#nx-drawer').hasClass('nx-open');
        if (isOpen) {
            $('#nx-body').show();
        } else {
            $('#nx-body').hide();
        }
    });

    // Tab switching
    $(document).on('click', '.nx-tab', function () {
        const tab = $(this).data('tab');
        switchTab(tab);
    });

    // Timer controls
    $('#nx-timer-pause').on('click', function () {
        toggleTimer();
    });

    $('#nx-timer-reset').on('click', function () {
        resetTimer();
    });

    // Graph metric change
    $('#nx-graph-metric').on('change', function () {
        renderGraph();
    });

    // Lorebook search
    $('#nx-lb-search').on('input', function () {
        state.lbFilter = $(this).val().toLowerCase();
        renderLorebookEntries();
    });

    // Lorebook book select
    $('#nx-lb-book').on('change', function () {
        state.lbBook = $(this).val();
        renderLorebookEntries();
    });

    // Lorebook refresh
    $('#nx-lb-refresh').on('click', function () {
        populateLorebookSelect();
        renderLorebookEntries();
    });

    // Quick Settings sliders
    bindSlider('nx-qs-temp', 'nx-qs-temp-val', 'temperature', 0, 2);
    bindSlider('nx-qs-ctx', 'nx-qs-ctx-val', 'max_context', 512, 32768);
    bindSlider('nx-qs-topp', 'nx-qs-topp-val', 'top_p', 0, 1);
    bindSlider('nx-qs-topk', 'nx-qs-topk-val', 'top_k', 0, 200);
    bindSlider('nx-qs-rep', 'nx-qs-rep-val', 'repetition_penalty', 1, 1.5);

    // On tab switch to settings, refresh values from context
    $(document).on('nx-tab-switched', function (e, tab) {
        if (tab === 'settings') refreshQSValues();
        if (tab === 'lorebook') { populateLorebookSelect(); renderLorebookEntries(); }
        if (tab === 'timer') refreshContextStats();
    });
}

function switchTab(tab) {
    state.activeTab = tab;
    $('.nx-tab').removeClass('nx-tab-active');
    $(`.nx-tab[data-tab="${tab}"]`).addClass('nx-tab-active');
    $('.nx-panel').removeClass('nx-panel-active');
    $(`#nx-panel-${tab}`).addClass('nx-panel-active');
    $(document).trigger('nx-tab-switched', [tab]);
}

// ══════════════════════════════════════════════════════════════════
//  Events
// ══════════════════════════════════════════════════════════════════

function registerEvents() {
    // New AI message → update stats + graph
    eventSource.on(event_types.MESSAGE_RECEIVED, (msgId) => {
        recomputeStats();
        updateGraph(msgId);
        makeMessagesInspectable();
    });

    // User message → update stats
    eventSource.on(event_types.MESSAGE_SENT, () => {
        recomputeStats();
        makeMessagesInspectable();
    });

    // Message rendered → add badge, make inspectable
    eventSource.on(event_types.CHARACTER_MESSAGE_RENDERED, (msgId) => {
        injectMsgBadge(msgId, false);
        makeMessagesInspectable();
    });

    eventSource.on(event_types.USER_MESSAGE_RENDERED, (msgId) => {
        injectMsgBadge(msgId, true);
        makeMessagesInspectable();
    });

    // Message edited/deleted → recompute
    eventSource.on(event_types.MESSAGE_EDITED, () => { recomputeStats(); });
    eventSource.on(event_types.MESSAGE_DELETED, () => { recomputeStats(); });

    // Chat changed → reset everything
    eventSource.on(event_types.CHAT_CHANGED, () => {
        state.graphPoints = [];
        state.inspectedMsgId = null;
        $('#nx-mi-data').removeClass('nx-mi-visible');
        $('#nx-mi-idle').show();
        recomputeStats();
        buildGraphFromHistory();
        refreshContextStats();
    });

    // App ready → initial build
    eventSource.on(event_types.APP_READY, () => {
        recomputeStats();
        buildGraphFromHistory();
        refreshContextStats();
    });

    // Generation ended → refresh context stats
    eventSource.on(event_types.GENERATION_ENDED, () => {
        refreshContextStats();
    });
}

// ══════════════════════════════════════════════════════════════════
//  Story Stats
// ══════════════════════════════════════════════════════════════════

function recomputeStats() {
    const ctx = SillyTavern.getContext();
    const chat = ctx.chat || [];

    let words = 0, chars = 0, tokens = 0, aiMsgs = 0, userMsgs = 0;

    for (const msg of chat) {
        if (msg.is_system) continue;
        const text = msg.mes || '';
        const w = countWords(text);
        const c = text.length;
        const t = msg.extra?.token_count || 0;

        words += w;
        chars += c;
        tokens += t;

        if (msg.is_user) userMsgs++;
        else aiMsgs++;
    }

    const msgs = aiMsgs + userMsgs;
    state.stats = { words, chars, tokens, msgs, aiMsgs, userMsgs };

    // Update DOM
    $('#nx-s-msgs').text(fmtNum(msgs));
    $('#nx-s-words').text(fmtNum(words));
    $('#nx-s-tokens').text(fmtNum(tokens));
    $('#nx-s-chars').text(fmtNum(chars));
    $('#nx-s-ai').text(fmtNum(aiMsgs));
    $('#nx-s-user').text(fmtNum(userMsgs));

    // Averages (AI messages only)
    if (aiMsgs > 0) {
        const aiWords = chat
            .filter(m => !m.is_user && !m.is_system)
            .reduce((s, m) => s + countWords(m.mes || ''), 0);
        const aiChars = chat
            .filter(m => !m.is_user && !m.is_system)
            .reduce((s, m) => s + (m.mes || '').length, 0);
        const aiTokens = chat
            .filter(m => !m.is_user && !m.is_system)
            .reduce((s, m) => s + (m.extra?.token_count || 0), 0);

        $('#nx-s-avgwords').text(fmtNum(Math.round(aiWords / aiMsgs)));
        $('#nx-s-avgtokens').text(aiTokens > 0 ? fmtNum(Math.round(aiTokens / aiMsgs)) : '—');
        $('#nx-s-avgchars').text(fmtNum(Math.round(aiChars / aiMsgs)));
    } else {
        $('#nx-s-avgwords, #nx-s-avgtokens, #nx-s-avgchars').text('—');
    }
}

// ══════════════════════════════════════════════════════════════════
//  Session Timer
// ══════════════════════════════════════════════════════════════════

function startTimer() {
    state.sessionStart = Date.now();
    state.timerOffset = 0;
    state.timerPaused = false;
    state.timerInterval = setInterval(tickTimer, 1000);
}

function tickTimer() {
    if (state.timerPaused) return;
    const elapsed = Date.now() - state.sessionStart - state.timerOffset;
    $('#nx-timer-display').text(formatDuration(elapsed));
}

function toggleTimer() {
    if (state.timerPaused) {
        // Resume
        state.timerOffset += Date.now() - state._pauseTs;
        state.timerPaused = false;
        $('#nx-timer-pause').text('Pause');
    } else {
        // Pause
        state._pauseTs = Date.now();
        state.timerPaused = true;
        $('#nx-timer-pause').text('Resume');
    }
}

function resetTimer() {
    state.sessionStart = Date.now();
    state.timerOffset = 0;
    state.timerPaused = false;
    $('#nx-timer-pause').text('Pause');
    $('#nx-timer-display').text('00:00:00');
}

function refreshContextStats() {
    try {
        const ctx = SillyTavern.getContext();
        const maxCtx = ctx.max_context || ctx.power_user?.max_context || 0;
        const chat = ctx.chat || [];
        const usedTokens = chat.reduce((s, m) => s + (m.extra?.token_count || 0), 0);

        $('#nx-ctx-max').text(maxCtx > 0 ? fmtNum(maxCtx) : '—');
        $('#nx-ctx-used').text(fmtNum(usedTokens));
        if (maxCtx > 0 && usedTokens > 0) {
            const pct = Math.min(100, Math.round((usedTokens / maxCtx) * 100));
            $('#nx-ctx-pct').text(pct + '%');
        } else {
            $('#nx-ctx-pct').text('—');
        }
    } catch (e) {
        // silent
    }
}

// ══════════════════════════════════════════════════════════════════
//  Response Length Graph
// ══════════════════════════════════════════════════════════════════

function buildGraphFromHistory() {
    const ctx = SillyTavern.getContext();
    const chat = ctx.chat || [];
    state.graphPoints = [];

    chat.forEach((msg, idx) => {
        if (!msg.is_user && !msg.is_system) {
            const text = msg.mes || '';
            state.graphPoints.push({
                words: countWords(text),
                chars: text.length,
                tokens: msg.extra?.token_count || 0,
                idx,
            });
            if (state.graphPoints.length > MAX_GRAPH_POINTS) {
                state.graphPoints.shift();
            }
        }
    });

    renderGraph();
}

function updateGraph(msgId) {
    const ctx = SillyTavern.getContext();
    const msg = ctx.chat?.[msgId];
    if (!msg || msg.is_user || msg.is_system) return;

    const text = msg.mes || '';
    state.graphPoints.push({
        words: countWords(text),
        chars: text.length,
        tokens: msg.extra?.token_count || 0,
        idx: msgId,
    });

    if (state.graphPoints.length > MAX_GRAPH_POINTS) {
        state.graphPoints.shift();
    }

    renderGraph();
}

function renderGraph() {
    const metric = $('#nx-graph-metric').val() || 'words';
    const points = state.graphPoints;

    $('#nx-graph-count').text(points.length);

    if (points.length < 2) {
        $('#nx-chart-svg').hide();
        $('#nx-chart-empty').text(
            points.length === 0
                ? 'No AI responses yet in this chat'
                : 'Need at least 2 responses to draw graph'
        ).show();
        $('#nx-g-min, #nx-g-avg, #nx-g-max, #nx-g-last').text('—');
        return;
    }

    const vals = points.map(p => p[metric] || 0);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const avg = Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
    const last = vals[vals.length - 1];

    $('#nx-g-min').text(fmtNum(min));
    $('#nx-g-avg').text(fmtNum(avg));
    $('#nx-g-max').text(fmtNum(max));
    $('#nx-g-last').text(fmtNum(last));

    // Build SVG polyline
    const pad = 6;
    const W = 100, H = 100;
    const range = max - min || 1;
    const n = vals.length;

    const coords = vals.map((v, i) => {
        const x = pad + (i / (n - 1)) * (W - pad * 2);
        const y = (H - pad) - ((v - min) / range) * (H - pad * 2);
        return `${x.toFixed(2)},${y.toFixed(2)}`;
    });

    const polyline = coords.join(' ');

    // Area fill polygon (close down to bottom)
    const firstX = pad.toFixed(2);
    const lastX = (pad + ((n - 1) / (n - 1)) * (W - pad * 2)).toFixed(2);
    const area = `${firstX},${H - pad} ` + polyline + ` ${lastX},${H - pad}`;

    const svgContent = `
      <defs>
        <linearGradient id="nx-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="rgba(123,98,255,0.45)" />
          <stop offset="100%" stop-color="rgba(123,98,255,0)" />
        </linearGradient>
      </defs>
      <polygon points="${area}" fill="url(#nx-grad)" />
      <polyline points="${polyline}" fill="none" stroke="rgba(167,139,250,0.9)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
      ${coords.map((c, i) => {
          const [cx, cy] = c.split(',');
          const isLast = i === coords.length - 1;
          return `<circle cx="${cx}" cy="${cy}" r="${isLast ? '2.5' : '1.8'}"
            fill="${isLast ? '#a78bfa' : 'rgba(167,139,250,0.6)'}"
            stroke="${isLast ? 'rgba(255,255,255,0.3)' : 'none'}"
            stroke-width="1" />`;
      }).join('')}
    `;

    const $svg = $('#nx-chart-svg');
    $svg.html(svgContent);
    $svg.show();
    $('#nx-chart-empty').hide();
}

// ══════════════════════════════════════════════════════════════════
//  Lorebook Viewer
// ══════════════════════════════════════════════════════════════════

function populateLorebookSelect() {
    const $sel = $('#nx-lb-book');
    $sel.empty();

    // Gather available lorebook names
    const bookNames = Object.keys(world_info || {});
    const selNames = selected_world_info || [];

    // Prefer currently selected world infos first
    const ordered = [...new Set([...selNames, ...bookNames])];

    if (ordered.length === 0) {
        $sel.append('<option value="">— No lorebooks found —</option>');
        state.lbBook = '';
        return;
    }

    ordered.forEach(name => {
        const isActive = selNames.includes(name);
        const label = isActive ? `★ ${name}` : name;
        $sel.append(`<option value="${name}"${isActive ? ' selected' : ''}>${label}</option>`);
    });

    // Default to first active, or first available
    state.lbBook = ordered[0];
}

function renderLorebookEntries() {
    const $list = $('#nx-lb-list');
    $list.empty();

    const bookName = state.lbBook || $('#nx-lb-book').val();
    if (!bookName) {
        $list.html('<div class="nx-lb-empty">No lorebook selected.</div>');
        return;
    }

    const book = world_info?.[bookName];
    if (!book?.entries) {
        $list.html('<div class="nx-lb-empty">Lorebook is empty or not loaded.</div>');
        return;
    }

    let entries = Object.values(book.entries);

    // Filter
    if (state.lbFilter) {
        entries = entries.filter(e =>
            (e.comment || '').toLowerCase().includes(state.lbFilter) ||
            (e.key || []).some(k => k.toLowerCase().includes(state.lbFilter)) ||
            (e.content || '').toLowerCase().includes(state.lbFilter)
        );
    }

    if (entries.length === 0) {
        $list.html('<div class="nx-lb-empty">No matching entries.</div>');
        return;
    }

    // Sort: enabled first, then by order
    entries.sort((a, b) => {
        if (a.disable !== b.disable) return a.disable ? 1 : -1;
        return (a.order || 0) - (b.order || 0);
    });

    for (const entry of entries) {
        const name = entry.comment || `Entry #${entry.uid}`;
        const isDisabled = !!entry.disable;
        const isConstant = !!entry.constant;
        const keys = (entry.key || []).join(', ') || '(no keywords)';

        const $entry = $(`
          <div class="nx-lb-entry${isDisabled ? ' nx-lb-disabled' : ''}" data-uid="${entry.uid}">
            <button class="nx-lb-toggle" title="${isDisabled ? 'Enable' : 'Disable'} entry"></button>
            <div class="nx-lb-info">
              <div class="nx-lb-name" title="${escHtml(name)}">${escHtml(name)}</div>
              <div class="nx-lb-meta">
                ${isConstant ? '<span class="nx-lb-tag const">CONST</span>' : ''}
                <span class="nx-lb-tag keys" title="${escHtml(keys)}">${escHtml(keys)}</span>
              </div>
            </div>
          </div>
        `);

        // Toggle enable/disable
        $entry.find('.nx-lb-toggle').on('click', function (e) {
            e.stopPropagation();
            entry.disable = !entry.disable;
            $entry.toggleClass('nx-lb-disabled', entry.disable);
            // Trigger ST save
            try { saveSettingsDebounced(); } catch (_) {}
        });

        $list.append($entry);
    }
}

// ══════════════════════════════════════════════════════════════════
//  Message Inspector
// ══════════════════════════════════════════════════════════════════

function makeMessagesInspectable() {
    // Remove old handlers first to avoid duplicate bindings
    $(document).off('click.nxinspect', '.mes');
    $(document).on('click.nxinspect', '.mes', function () {
        const msgId = parseInt($(this).attr('mesid'), 10);
        if (!isNaN(msgId)) inspectMessage(msgId, this);
    });
}

function inspectMessage(msgId, el) {
    const ctx = SillyTavern.getContext();
    const msg = ctx.chat?.[msgId];
    if (!msg) return;

    // Highlight
    $('.mes').removeClass('nx-inspected');
    $(el).addClass('nx-inspected');

    state.inspectedMsgId = msgId;

    // Switch to inspector tab if not already
    if (state.activeTab !== 'inspector') {
        switchTab('inspector');
    }

    const text = msg.mes || '';
    const words = countWords(text);
    const chars = text.length;
    const tokens = msg.extra?.token_count || null;
    const isUser = msg.is_user;
    const name = msg.name || (isUser ? 'You' : 'Character');

    $('#nx-mi-idle').hide();
    $('#nx-mi-data').addClass('nx-mi-visible');

    $('#nx-mi-avatar').text(isUser ? '👤' : '🤖');
    $('#nx-mi-name').text(name);
    $('#nx-mi-role').text(isUser ? 'USER' : 'AI');
    $('#nx-mi-date').text(msg.send_date ? formatDate(msg.send_date) : 'Unknown date');

    $('#nx-mi-words').text(fmtNum(words));
    $('#nx-mi-tokens').text(tokens !== null ? fmtNum(tokens) : '—');
    $('#nx-mi-chars').text(fmtNum(chars));
    $('#nx-mi-idx').text(`#${msgId + 1}`);

    $('#nx-mi-preview').text(text.slice(0, 200));
}

function injectMsgBadge(msgId, isUser) {
    const ctx = SillyTavern.getContext();
    const msg = ctx.chat?.[msgId];
    if (!msg) return;

    const $mes = $(`.mes[mesid="${msgId}"]`);
    if (!$mes.length) return;

    // Remove old badge
    $mes.find('.nx-msg-badge').remove();

    const text = msg.mes || '';
    const words = countWords(text);
    const tokens = msg.extra?.token_count;

    const tokenStr = tokens ? ` · ${fmtNum(tokens)}t` : '';
    const badge = `<span class="nx-msg-badge">${fmtNum(words)}w${tokenStr}</span>`;

    // Inject next to the name element
    const $name = $mes.find('.name_text, .ch_name');
    if ($name.length) {
        $name.first().after(badge);
    }
}

// ══════════════════════════════════════════════════════════════════
//  Quick Settings
// ══════════════════════════════════════════════════════════════════

function bindSlider(sliderId, valId, pwrKey, min, max) {
    const $slider = $(`#${sliderId}`);
    const $val = $(`#${valId}`);

    $slider.on('input', function () {
        const v = parseFloat($(this).val());
        const display = Number.isInteger(v) ? v : v.toFixed(pwrKey === 'temperature' || pwrKey === 'top_p' ? 2 : 0);
        $val.text(display);
        updateSliderFill(this);

        // Write to power_user
        try {
            const ctx = SillyTavern.getContext();
            if (ctx.power_user) {
                ctx.power_user[pwrKey] = v;
                // Sync ST UI element if it exists
                const stInputId = {
                    temperature: '#temperature',
                    max_context: '#max_context',
                    top_p: '#top_p',
                    top_k: '#top_k',
                    repetition_penalty: '#repetition_penalty',
                }[pwrKey];
                if (stInputId) {
                    $(stInputId).val(v).trigger('input');
                }
                saveSettingsDebounced();
            }
        } catch (e) { /* silent */ }
    });
}

function refreshQSValues() {
    try {
        const ctx = SillyTavern.getContext();
        const pu = ctx.power_user || {};

        setSlider('nx-qs-temp', 'nx-qs-temp-val', pu.temperature ?? 1, 2);
        setSlider('nx-qs-ctx', 'nx-qs-ctx-val', pu.max_context ?? 4096, 0);
        setSlider('nx-qs-topp', 'nx-qs-topp-val', pu.top_p ?? 1, 2);
        setSlider('nx-qs-topk', 'nx-qs-topk-val', pu.top_k ?? 40, 0);
        setSlider('nx-qs-rep', 'nx-qs-rep-val', pu.repetition_penalty ?? 1, 2);
    } catch (e) { /* silent */ }
}

function setSlider(sliderId, valId, value, decimals) {
    const $sl = $(`#${sliderId}`);
    const $val = $(`#${valId}`);
    $sl.val(value);
    $val.text(decimals > 0 ? parseFloat(value).toFixed(decimals) : Math.round(value));
    updateSliderFill($sl[0]);
}

function updateSliderFill(el) {
    const min = parseFloat(el.min) || 0;
    const max = parseFloat(el.max) || 1;
    const val = parseFloat(el.value) || 0;
    const pct = ((val - min) / (max - min)) * 100;
    el.style.setProperty('--nx-slider-pct', `${pct.toFixed(1)}%`);
}

// ══════════════════════════════════════════════════════════════════
//  Utilities
// ══════════════════════════════════════════════════════════════════

function countWords(text) {
    return (text || '').trim().split(/\s+/).filter(Boolean).length;
}

function fmtNum(n) {
    if (n == null || isNaN(n)) return '—';
    if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M';
    if (n >= 10_000) return (n / 1000).toFixed(1) + 'k';
    return n.toLocaleString();
}

function formatDuration(ms) {
    const s = Math.floor(ms / 1000);
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    return [h, m, sec].map(v => String(v).padStart(2, '0')).join(':');
}

function formatDate(dateStr) {
    try {
        const d = new Date(dateStr);
        return d.toLocaleString();
    } catch {
        return dateStr;
    }
}

function escHtml(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}
