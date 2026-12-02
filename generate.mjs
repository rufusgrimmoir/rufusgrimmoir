import sharp from "sharp";
import { readFileSync, writeFileSync } from "node:fs";

const login = process.env.GH_USER || process.env.GITHUB_REPOSITORY_OWNER;
const query = `query($login:String!,$after:String){user(login:$login){name login bio location company avatarUrl(size:240) followers{totalCount} contributionsCollection{contributionCalendar{totalContributions}} repositories(ownerAffiliations:OWNER,isFork:false,first:100,after:$after){totalCount pageInfo{hasNextPage endCursor} nodes{stargazerCount}}}}`;

const W = 876, H = 498, PAD = 34, CX = 693, CY = 217, R = 167;
const N = 76, M = 64, P = 4.4, GX0 = CX - (N * P) / 2, GY0 = CY - (N * P) / 2;
const LEVELS = [0.28, 0.46, 0.64, 0.82, 1], CUT = 0.1;
const ARCS = [[8, 36, "b"], [55, 83, "b"], [102, 129, "b"], [148, 176, "b"], [195, 222, "o"], [241, 269, "o"], [288, 316, "o"], [320, 349, "o"]];
const SPARKS = [[-108, -77], [113, -110], [-4, -158], [-127, 98], [-157, -25], [105, 122], [160, 8], [-17, 160]];
const font = ["mono", "mono-bold"].map(f => readFileSync(new URL(`./fonts/${f}.woff`, import.meta.url)).toString("base64"));

let after = null, stars = 0, user;
do {
  const r = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `bearer ${process.env.GH_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables: { login, after } })
  });
  const json = await r.json();
  if (!r.ok || !json.data?.user) throw new Error(JSON.stringify(json));
  user = json.data.user;
  stars += user.repositories.nodes.reduce((a, n) => a + n.stargazerCount, 0);
  after = user.repositories.pageInfo.hasNextPage ? user.repositories.pageInfo.endCursor : null;
} while (after);

const ar = await fetch(user.avatarUrl);
if (!ar.ok) throw new Error(`avatar ${ar.status}`);
const px = await sharp(Buffer.from(await ar.arrayBuffer())).flatten({ background: "#000" }).resize(M, M, { fit: "cover" }).greyscale().normalise().raw().toBuffer();

const edge = [];
for (let i = 0; i < M; i++) edge.push(px[i], px[(M - 1) * M + i], px[i * M], px[i * M + M - 1]);
const bg = edge.sort((x, y) => x - y)[edge.length >> 1] / 255, span = Math.max(bg, 1 - bg);
const lv = LEVELS.map(() => []);
for (let r = 0; r < M; r++) {
  for (let c = 0; c < M; c++) {
    const l = Math.abs(px[r * M + c] / 255 - bg) / span, dx = c + 0.5 - M / 2, dy = r + 0.5 - M / 2;
    if (l < CUT || dx * dx + dy * dy > (M / 2) ** 2) continue;
    lv[Math.min(LEVELS.length - 1, Math.floor((((l - CUT) / (1 - CUT)) ** 0.6) * LEVELS.length))].push(`<use href="#p" x="${(GX0 + (c + (N - M) / 2 + 0.5) * P).toFixed(1)}" y="${(GY0 + (r + (N - M) / 2 + 0.5) * P).toFixed(1)}"/>`);
  }
}

const safe = Object.fromEntries(Object.entries({
  name: user.name || user.login,
  login: user.login,
  headline: user.bio || user.company || "On the public internet",
  sub: [user.company, user.location].filter(Boolean).join("  /  ") || "On the public internet"
}).map(([k, v]) => [k, String(v).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]))]));

const words = safe.name.split(/\s+/);
const lines = words.length > 2 ? [words.slice(0, -1).join(" "), words.at(-1)] : words;
const fs = Math.min(54.5, Math.floor(470 / (Math.max(...lines.map(l => l.length)) * 0.602)));
const nameSvg = lines.map((l, i) => `<text x="${PAD + 1.5}" y="${180 + i * 68}" font-size="${fs}" font-weight="700" fill="url(#dots)" stroke="#cdd3df" stroke-width="1">${l}</text>`).join("");
const headY = 180 + (lines.length - 1) * 68 + 65;
const headline = safe.headline.length > 62 ? safe.headline.slice(0, 61) + "…" : safe.headline;
const sub = safe.sub.length > 62 ? safe.sub.slice(0, 61) + "…" : safe.sub;

const fmt = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
const stats = [
  ["REPOSITORIES", user.repositories.totalCount],
  ["STARS", stars],
  ["CONTRIBUTIONS", user.contributionsCollection.contributionCalendar.totalContributions],
  ["FOLLOWERS", user.followers.totalCount]
].map(([label, value], i) => `<text x="${PAD + i * 211}" y="430" font-size="9" letter-spacing="1.1" fill="#9aa3b8">${label}</text><circle cx="${PAD + i * 211 + 169}" cy="426" r="2.6" fill="#c2561a"/><text x="${PAD + i * 211}" y="463" font-size="22" fill="#f4f6fb">${fmt.format(value)}</text>`).join("");

const arcs = ARCS.map(([a, b, k]) => {
  const p = d => [(CX + R * Math.sin((d * Math.PI) / 180)).toFixed(1), (CY - R * Math.cos((d * Math.PI) / 180)).toFixed(1)];
  return `<path d="M${p(a)}A${R} ${R} 0 0 1 ${p(b)}" stroke="${k === "b" ? "#7a70bd" : "#b8625a"}" stroke-opacity=".75"/>`;
}).join("");
const sparks = SPARKS.map(([x, y]) => `<circle cx="${CX + x}" cy="${CY + y}" r=".8"/>`).join("");

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="M,'DejaVu Sans Mono',Menlo,Consolas,monospace">
<style>@font-face{font-family:M;font-weight:400;src:url(data:font/woff;base64,${font[0]}) format("woff")}@font-face{font-family:M;font-weight:700;src:url(data:font/woff;base64,${font[1]}) format("woff")}</style>
<defs>
<pattern id="grid" width="26" height="26" patternUnits="userSpaceOnUse"><path d="M26 0H0V26" fill="none" stroke="#fff" stroke-opacity=".035"/></pattern>
<pattern id="dots" width="5" height="5" patternUnits="userSpaceOnUse"><rect width="5" height="5" fill="#1c202b"/><rect x="1.05" y="1.05" width="2.9" height="2.9" rx=".8" fill="#e6e9f0"/></pattern>
<radialGradient id="glow" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#2b120f" stop-opacity=".6"/><stop offset=".7" stop-color="#2b120f" stop-opacity=".4"/><stop offset="1" stop-color="#2b120f" stop-opacity="0"/></radialGradient>
<path id="p" d="M-1.5-.6h3v1.2h-3zM-.6-1.5h1.2v3h-1.2z"/>
<clipPath id="card"><rect width="${W}" height="${H}" rx="22"/></clipPath>
</defs>
<g clip-path="url(#card)">
<rect width="${W}" height="${H}" fill="#070b17"/>
<rect width="${W}" height="${H}" fill="url(#grid)"/>
<circle cx="${CX}" cy="${CY}" r="215" fill="url(#glow)"/>
<circle cx="${CX}" cy="${CY}" r="${R}" fill="none" stroke="#181c29"/>
<g fill="none" stroke-width=".9">${arcs}</g>
<g fill="#c9cfe0" fill-opacity=".5">${sparks}</g>
<g fill="#ebe8e9">${lv.map((a, i) => `<g fill-opacity="${LEVELS[i]}">${a.join("")}</g>`).join("")}</g>
<text x="${PAD}" y="39" font-size="9.5" letter-spacing="2.2" fill="#9aa3b8">GITHUB / LIVING IDENTITY</text>
<text x="${W - PAD}" y="39" font-size="9" text-anchor="end" fill="#aeb6ca">@${safe.login}</text>
<text x="${PAD}" y="106" font-size="9.5" letter-spacing="3" fill="#c4631f">HELLO, WORLD. I'M</text>
${nameSvg}
<text x="${PAD}" y="${headY}" font-size="13" font-weight="700" fill="#f4f6fb">${headline}</text>
<text x="${PAD}" y="${headY + 25}" font-size="10" fill="#9fb0d4">${sub}</text>
<line x1="${PAD}" y1="395" x2="${W - PAD}" y2="395" stroke="#fff" stroke-opacity=".09"/>
${stats}
<text x="${W - PAD}" y="490" font-size="8" text-anchor="end" fill="#6c7489">github.com/${safe.login}</text>
</g>
<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="22" fill="none" stroke="#2a1712"/>
</svg>`;

writeFileSync("card.svg", svg);
