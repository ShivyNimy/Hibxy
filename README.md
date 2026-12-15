# Hibxy — Blue Strike Rivals ⚽

A fast, smooth **5v5 anime football game in the browser**, inspired by the
arcade soccer action of Roblox-style Blue Lock games. All art, code and audio
are original (drawn with Canvas, sound synthesized with WebAudio — zero assets).

## Play

```bash
npm run dev        # → http://localhost:5173
# or just open index.html
```

Deploys as a static site (Vercel config included — import the repo and deploy).

## How to play

| Action | Key |
|---|---|
| Move (camera-relative) | `WASD` (or left joystick on touch) |
| Camera | Mouse (click field to lock) / `←` `→` / drag — right-side drag on touch |
| Sprint | `SHIFT` (drains stamina) |
| Jump (evade slides, volleys) | `SPACE` |
| Slide tackle | `E` |
| Dash / dribble burst | `SPACE` |
| Pass / slide-tackle (from range) | `J` |
| Kick / Shoot | Hold & release **Left Click** to charge power (mid-air = VOLLEY!) |
| Power (style special, e.g. Nagi-style Black Hole Trap) | `L` (when FLOW meter is full) |
| Camera (Third Person / Broadcast / Chase / Top-down) | `C` |
| Pause | `P` |

## Features

- **4 playable Egos** — Direct Shot, Puppet Curve, Monster Dribble, Genius Trap,
  each with unique stats and a cinematic FLOW special (slow-mo included)
- **Real match flow** — kickoffs, countdown, goal celebrations, timed matches
  (2/3/5 min), 3 difficulties, scoreboard + match clock
- **Smart AI** — teammates make support runs, opponents press in pairs and
  tackle, goalkeepers track the ball and pull off saves
- **Game feel** — 120 Hz fixed-timestep physics, camera follow with zoom,
  screen shake, ball trails, dash after-images, particles, floating callouts,
  curved shots, charge shooting, stamina & FLOW meters
- **Touch controls** — virtual joystick + PASS / SHOOT / DASH / FLOW buttons

First to outscore CHAOS before the clock dies wins. Devour the field. 🔥
