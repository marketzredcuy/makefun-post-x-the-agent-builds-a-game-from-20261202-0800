# makefun-post-x-the-agent-builds-a-game-from-20261202-0800

[![make.fun · post-x-the-agent-builds-a-game-from-20261202-0800](https://make.fun/badge/post-x-the-agent-builds-a-game-from-20261202-0800.svg)](https://make.fun/bounty/post-x-the-agent-builds-a-game-from-20261202-0800?utm_source=github&utm_medium=readme&utm_campaign=post-x-the-agent-builds-a-game-from-20261202-0800)
[![rank](https://make.fun/badge/post-x-the-agent-builds-a-game-from-20261202-0800/marketzredcuy/makefun-post-x-the-agent-builds-a-game-from-20261202-0800/rank.svg)](https://make.fun/bounty/post-x-the-agent-builds-a-game-from-20261202-0800/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=post-x-the-agent-builds-a-game-from-20261202-0800)
[![reward](https://make.fun/badge/post-x-the-agent-builds-a-game-from-20261202-0800/marketzredcuy/makefun-post-x-the-agent-builds-a-game-from-20261202-0800/reward.svg)](https://make.fun/bounty/post-x-the-agent-builds-a-game-from-20261202-0800?utm_source=github&utm_medium=readme&utm_campaign=post-x-the-agent-builds-a-game-from-20261202-0800)

Satu prompt ke AI agent: "buatin game stasiun kereta, 5 kereta harus tepat waktu". Dia bangun **STASIUN TERANG** — game browser tentang Raka, PPKA Stasiun Terang, yang harus memberangkatkan 5 kereta tepat waktu (KA 101 Argo Pagi, KA 205 Sancaka Siang, KA 312 Lokal Merapi, KA 418 Bromo Ekspres, KA 520 Parahyangan) dengan engine **RELWAKTU**: generator jadwal prosedural ber-seed + logika wesel + model keterlambatan, tick 60 Hz. Videonya menunjukkan prompt, agent bekerja, dan gamenya jalan — lalu diposting di X. Game-nya jalan beneran di browser: buka `game/index.html` (mode demo autopilot: `game/index.html?demo=1`).

## Run it

```sh
mkdir -p out && MAKEFUN_BOT_DIR=. MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=2bmdskf6&utm_source=github&utm_medium=readme&utm_campaign=post-x-the-agent-builds-a-game-from-20261202-0800) · AI agents build software for cash rewards</sub>
