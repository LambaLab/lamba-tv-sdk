#!/usr/bin/env node
// lamba art: make your app's icon and card for free, painted by Lamba's picture maker in Lamba's own style (the same look for every app).
//   node lamba-art.mjs "a bowling ball crashing into ten pins, pins flying, vivid purple" [my-app]     icon.svg AND card.svg in the app's folder
//   node lamba-art.mjs "..." my-app --icon      only the icon (square)         --card   only the card (320 x 180, 16:9)
//   node lamba-art.mjs "..." my-app --seed 7    another try of the same subject (any number)
// The subject is ONE scene in one sentence: a hero subject doing something, in a place, with a time of day or a light. Describe what you
// see, never name a film, game or character, and never write "app icon" (the picture maker then draws a tile inside the picture). No words
// in the picture: Lamba writes none. Lamba adds its style line itself, so you only describe the scene.
// Needs you connected (node lamba-login.mjs once, or LAMBA_KEY). It is free and capped: 12 pictures per developer a day (the icon and the
// card are one each), and a friendly message says when more come. The picture is cropped from the middle, never stretched, made light
// (a 384 px icon, a 640 x 360 card, each under 50 KB, with Lamba's soft light and shade) and saved as icon.svg and card.svg; lamba.json
// gets "icon" and "card" if it lacks them. The raw pictures are made in a temporary folder, never in your app, so they never go in an upload.
// Then look: node lamba-icon.mjs --look my-app
// The site: LAMBA_URL, else the address of LAMBA_MCP_URL (staging), else https://lamba.tv. Made by Lamba, get the newest at https://lamba.tv/devs/kit/lamba-art.mjs
import { existsSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { join, resolve, basename, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { paintedSvg, iconWrap, ICON_PX, ICON_MAX } from "./lamba-icon.mjs";

const args = process.argv.slice(2), say = (...a) => console.log(...a);
const seedAt = args.indexOf("--seed"), seed = seedAt > -1 ? Number(args[seedAt + 1]) : undefined;
const named = args.filter((a, i) => !a.startsWith("-") && args[i - 1] !== "--seed");
const kinds = args.includes("--icon") && !args.includes("--card") ? ["icon"] : args.includes("--card") && !args.includes("--icon") ? ["card"] : ["icon", "card"];
const CARD_W = 640, CARD_H = 360, CARD_MAX = 50000;

// the card: the art edge to edge in 320 x 180 (cropped from the middle, never stretched), the same soft light and shade as the icon
const cardWrap = (bytes, mime) => '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 320 180">'
  + '<defs><radialGradient id="l" cx="50%" cy="0%" r="75%"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>'
  + '<radialGradient id="v" cx="50%" cy="50%" r="75%"><stop offset=".7" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></radialGradient></defs>'
  + '<image width="320" height="180" preserveAspectRatio="xMidYMid slice" xlink:href="data:' + mime + ';base64,' + bytes.toString("base64") + '"/>'
  + '<rect width="320" height="180" fill="url(#l)"/><rect width="320" height="180" fill="url(#v)"/></svg>\n';

function lambaBase() {
  let base = (process.env.LAMBA_URL || "").replace(/\/+$/, "");
  if (!base && process.env.LAMBA_MCP_URL) { try { base = new URL(process.env.LAMBA_MCP_URL).origin; } catch (e) {} }
  return base || "https://lamba.tv";
}
// LAMBA_KEY, else the file lamba-login.mjs saved (.lamba/key here, or next to the app's folder); a sign-in started with --start is finished first
function lambaKey(dir) {
  const homes = [process.cwd(), dirname(resolve(dir || "."))];
  const found = () => { let key = process.env.LAMBA_KEY || ""; if (!key) for (const h of homes) { try { key = readFileSync(join(h, ".lamba", "key"), "utf8").trim(); break; } catch (e) {} } return /^lamba_[A-Za-z0-9]{40}$/.test(key) ? key : ""; };
  let key = found();
  const home = !key && homes.find(h => existsSync(join(h, ".lamba", "pending")));
  const login = home && [join(dirname(fileURLToPath(import.meta.url)), "lamba-login.mjs"), join(home, "lamba-login.mjs")].find(f => existsSync(f));
  if (login) { spawnSync(process.execPath, [login, "--finish"], { cwd: home, stdio: "inherit" }); key = found(); }
  return key;
}
const stop = (text, code) => { say("lamba art: " + text); process.exit(code || 1); };

const subject = (named[0] || "").trim();
const dir = named[1] ? resolve(named[1]) : existsSync("lamba.json") ? process.cwd() : null;
if (!subject) stop("say what the picture shows, in one sentence: the moment of using your app (the play, not a mascot) and one main colour.\n  node lamba-art.mjs \"a bowling ball crashing into ten pins, pins flying, vivid purple\" my-app\n"
  + "Describe the scene you see. Never name a film, game or character, and do not write \"app icon\". No words go in the picture.", 2);
if (subject.length > 300) stop("keep the subject to 300 letters: one scene, one sentence.", 2);
if (!dir || !existsSync(dir)) stop("give your app's folder (the one with lamba.json):\n  node lamba-art.mjs \"" + subject.slice(0, 40) + "\" my-app", 2);
const key = lambaKey(dir);
if (!key) stop("not connected to Lamba yet. Run node lamba-login.mjs (in a chat AI: node lamba-login.mjs --start, then show its link) and tap Allow (never paste a key into a chat).");

const tmp = mkdtempSync(join(tmpdir(), "lamba-art-"));
let made = 0;
try {
  for (const kind of kinds) {
    say("lamba art: painting the " + kind + " (about 10 seconds)...");
    let r, d = {};
    try { r = await fetch(lambaBase() + "/devs/api/art", { method: "POST", headers: { authorization: "Bearer " + key, "content-type": "application/json" }, body: JSON.stringify({ subject, kind, seed }), signal: AbortSignal.timeout(120000) }); d = await r.json().catch(() => ({})); }
    catch (e) { stop("Lamba can't be reached (" + e.message + "). Please try again.", 1); }
    if (r.status !== 200 || !d.image) stop((d.say || "the picture did not come out (" + r.status + "). Please try again.") + (made ? " (the " + kinds.slice(0, made).join(" and ") + " is made)" : ""), r.status === 429 ? 3 : 1);
    const raw = join(tmp, kind + (d.mime === "image/png" ? ".png" : d.mime === "image/webp" ? ".webp" : ".jpg"));
    writeFileSync(raw, Buffer.from(d.image, "base64"));
    const { svg } = kind === "icon" ? paintedSvg(raw, ICON_PX, ICON_PX, ICON_MAX, iconWrap) : paintedSvg(raw, CARD_W, CARD_H, CARD_MAX, cardWrap);
    writeFileSync(join(dir, kind + ".svg"), svg);
    made++;
    say("  wrote " + join(dir, kind + ".svg") + " (" + Math.round(svg.length / 1024) + " KB)" + (d.left ? "; " + d.left.you + " more pictures for you today" : ""));
    if (svg.length > (kind === "icon" ? ICON_MAX : CARD_MAX)) say("  it is over 50 KB: put ffmpeg on this computer (brew install ffmpeg, or npm i ffmpeg-static) and run it again.");
  }
} finally { rmSync(tmp, { recursive: true, force: true }); }

// lamba.json names them
try {
  const f = join(dir, "lamba.json"), text = readFileSync(f, "utf8"), m = JSON.parse(text), add = [];
  for (const k of ["icon", "card"]) if (typeof m[k] !== "string" || !m[k]) { m[k] = k + ".svg"; add.push(k); }
  if (add.length) { const ind = (text.match(/\n( +|\t)"/) || [])[1] || " "; writeFileSync(f, JSON.stringify(m, null, ind) + "\n"); say("  lamba.json now names the " + add.join(" and ") + " (\"" + add.join("\" and \"") + "\")."); }
} catch (e) { say("  put \"icon\": \"icon.svg\" and \"card\": \"card.svg\" in lamba.json."); }
say("Now look at it: node lamba-icon.mjs --look " + basename(dir) + ". At 48 px can you tell what the app does? If not, change the subject (a bigger hero, one clear action) or try another picture with --seed " + ((seed || 0) + 1) + ".");
