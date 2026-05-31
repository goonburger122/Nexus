# ST Nexus

> An advanced quality-of-life extension for [SillyTavern](https://github.com/SillyTavern/SillyTavern). No preset dependencies — just pure utility with a premium dark UI.

---

## Install

### Via SillyTavern (recommended)

1. Open SillyTavern
2. Go to **Extensions → Install Extension**
3. Paste this repo's URL and click **Install**

### Manual

1. Clone into your extensions folder:
   ```bash
   cd SillyTavern/data/<your-user>/extensions/
   git clone https://github.com/<you>/st-nexus
   ```
2. Restart SillyTavern — ST Nexus appears at the top of the Extensions panel.

---

## Features

| Tab | What it does |
|---|---|
| **📊 Stats** | Live word count, token count, char count, message breakdown (AI vs you), averages per AI response |
| **⏱ Timer** | Session timer with pause/resume/reset + context usage (tokens used vs your context limit, % consumed) |
| **📈 Graph** | SVG sparkline of AI response lengths over time — switch between words, tokens, or chars |
| **📖 Lorebook** | Browse any loaded World Info book, search entries, toggle entries on/off (auto-saved) |
| **🔍 Inspector** | Click any chat message to see its word count, token count, char count, date, and a text preview |
| **⚙ Settings** | Quick-access sliders for Temperature, Context Length, Top P, Top K, Rep Penalty — synced with ST's own UI |

**Bonus:** Every chat message shows a subtle `words · tokens` badge on hover.

---

## Files

```
st-nexus/
├── manifest.json   — extension metadata
├── index.js        — all logic
└── style.css       — full UI theme
```

---

## Notes

- Token counts require ST to have computed them (happens after generation). Older messages without token data show `—`.
- The **Lorebook tab** reads from whatever World Info books are currently loaded. Toggle changes are saved via ST's own save system.
- The **Inspector** auto-switches to its tab when you click a message.
- The **Settings** sliders write to ST's `power_user` object and trigger ST's own UI inputs, so everything stays in sync.
