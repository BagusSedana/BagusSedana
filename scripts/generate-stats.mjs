#!/usr/bin/env node
/**
 * Generates self-hosted dark-theme SVG stats cards for a GitHub profile README.
 * Zero external dependencies — runs on Node 20+ using native fetch().
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const USERNAME = process.env.GITHUB_USERNAME || "BagusSedana";
const TOKEN = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;

if (!TOKEN) {
  console.error("Missing GITHUB_TOKEN or GH_TOKEN environment variable.");
  process.exit(1);
}

const THEME = {
  bg: "#0D1117",
  cardBg: "#161B22",
  border: "#21262D",
  accent: "#10B981",
  accentSoft: "#34D399",
  textPrimary: "#F0F6FC",
  textSecondary: "#C9D1D9",
  textMuted: "#8B949E",
  grid: "#21262D",
};

const QUERY = `
query($login: String!) {
  user(login: $login) {
    login
    name
    followers { totalCount }
    repositories(first: 100, ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC) {
      totalCount
      nodes {
        name
        stargazerCount
        forkCount
        languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
          edges {
            size
            node {
              name
              color
            }
          }
        }
      }
    }
    contributionsCollection {
      totalCommitContributions
      totalPullRequestContributions
      totalIssueContributions
      totalRepositoryContributions
      restrictedContributionsCount
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays {
            date
            contributionCount
          }
        }
      }
    }
  }
}
`;

function esc(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function fmtNum(n) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 10_000) return `${(n / 1_000).toFixed(1)}k`;
  return n.toLocaleString("en-US");
}

async function fetchProfileData() {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: {
      Authorization: `bearer ${TOKEN}`,
      "Content-Type": "application/json",
      "User-Agent": `${USERNAME}-profile-stats`,
    },
    body: JSON.stringify({ query: QUERY, variables: { login: USERNAME } }),
  });

  if (!res.ok) {
    throw new Error(`GitHub GraphQL HTTP ${res.status}: ${await res.text()}`);
  }

  const json = await res.json();
  if (json.errors?.length) {
    throw new Error(`GitHub GraphQL errors: ${JSON.stringify(json.errors)}`);
  }
  return json.data.user;
}

function buildStatsSvg(user) {
  const repos = user.repositories.nodes;
  const totalStars = repos.reduce((sum, r) => sum + r.stargazerCount, 0);
  const totalForks = repos.reduce((sum, r) => sum + r.forkCount, 0);
  const publicRepos = user.repositories.totalCount;
  const c = user.contributionsCollection;
  const totalCommits = c.totalCommitContributions;
  const totalPrsIssues = c.totalPullRequestContributions + c.totalIssueContributions;
  const reposCreatedYear = c.totalRepositoryContributions;
  const totalYear = c.contributionCalendar.totalContributions;
  const last30Days = c.contributionCalendar.weeks
    .flatMap((w) => w.contributionDays)
    .slice(-30)
    .reduce((sum, d) => sum + d.contributionCount, 0);

  const rows = [
    {
      label: "Total Commits (1Y)",
      value: fmtNum(totalCommits),
      icon: `<path d="M11.93 8.5a4.002 4.002 0 0 1-7.86 0H.75a.75.75 0 0 1 0-1.5h3.32a4.002 4.002 0 0 1 7.86 0h3.32a.75.75 0 0 1 0 1.5Zm-1.43-.75a2.5 2.5 0 1 0-5 0 2.5 2.5 0 0 0 5 0Z"/>`,
    },
    {
      label: "Public Repositories",
      value: fmtNum(publicRepos),
      icon: `<path d="M2 2.5A2.5 2.5 0 0 1 4.5 0h8.75a.75.75 0 0 1 .75.75v12.5a.75.75 0 0 1-.75.75h-2.5a.75.75 0 0 1 0-1.5h1.75v-2h-8a1 1 0 0 0-.714 1.7.75.75 0 1 1-1.072 1.05A2.495 2.495 0 0 1 2 11.5Zm10.5-1h-8a1 1 0 0 0-1 1v6.708A2.486 2.486 0 0 1 4.5 9h8Z"/>`,
    },
    {
      label: "Repos Created (1Y)",
      value: fmtNum(reposCreatedYear),
      icon: `<path d="M7.75 2a.75.75 0 0 1 .75.75V7h4.25a.75.75 0 0 1 0 1.5H8.5v4.25a.75.75 0 0 1-1.5 0V8.5H2.75a.75.75 0 0 1 0-1.5H7V2.75A.75.75 0 0 1 7.75 2Z"/>`,
    },
    {
      label: totalPrsIssues > 0 ? "PRs & Issues (1Y)" : "Contribs (Last 30D)",
      value: fmtNum(totalPrsIssues > 0 ? totalPrsIssues : last30Days),
      icon: `<path d="M1.5 1.75V13.5h13.75a.75.75 0 0 1 0 1.5H.75a.75.75 0 0 1-.75-.75V1.75a.75.75 0 0 1 1.5 0Zm14.28 2.53-5.25 5.25a.75.75 0 0 1-1.06 0L7 7.06 4.28 9.78a.751.751 0 0 1-1.042-.018.751.751 0 0 1-.018-1.042l3.25-3.25a.75.75 0 0 1 1.06 0L10 7.94l4.72-4.72a.751.751 0 0 1 1.042.018.751.751 0 0 1 .018 1.042Z"/>`,
    },
    {
      label: "Total Stars Earned",
      value: fmtNum(totalStars),
      icon: `<path d="M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.751.751 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Z"/>`,
    },
  ];

  // Progress ring scaled smoothly toward 500/yr milestone (clamped 15%..96%)
  const r = 42;
  const circ = 2 * Math.PI * r;
  const ratio = Math.max(0.15, Math.min(0.96, totalYear / 500));
  const dashOffset = (circ * (1 - ratio)).toFixed(2);

  const rowsMarkup = rows
    .map((row, idx) => {
      const y = 66 + idx * 25;
      return `
  <g transform="translate(24, ${y})">
    <svg x="0" y="-12" width="15" height="15" viewBox="0 0 16 16" fill="${THEME.accent}">
      ${row.icon}
    </svg>
    <text x="24" y="0" class="label">${esc(row.label)}</text>
    <text x="292" y="0" text-anchor="end" class="value">${esc(row.value)}</text>
  </g>`;
    })
    .join("");

  return `<svg width="495" height="195" viewBox="0 0 495 195" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(USERNAME)} GitHub Stats">
  <style>
    .title { font: 700 17px 'Segoe UI', Ubuntu, -apple-system, BlinkMacSystemFont, sans-serif; fill: ${THEME.accent}; }
    .label { font: 500 13px 'Segoe UI', Ubuntu, -apple-system, BlinkMacSystemFont, sans-serif; fill: ${THEME.textSecondary}; }
    .value { font: 700 13.5px 'Segoe UI', Ubuntu, -apple-system, BlinkMacSystemFont, sans-serif; fill: ${THEME.textPrimary}; }
    .ring-num { font: 800 22px 'Segoe UI', Ubuntu, -apple-system, BlinkMacSystemFont, sans-serif; fill: ${THEME.textPrimary}; }
    .ring-sub { font: 600 10.5px 'Segoe UI', Ubuntu, -apple-system, BlinkMacSystemFont, sans-serif; fill: ${THEME.accentSoft}; letter-spacing: 0.4px; }
    .ring-cap { font: 500 10px 'Segoe UI', Ubuntu, -apple-system, BlinkMacSystemFont, sans-serif; fill: ${THEME.textMuted}; }
  </style>

  <rect x="0.5" y="0.5" width="494" height="194" rx="8" fill="${THEME.bg}" stroke="${THEME.border}" />
  <text x="24" y="34" class="title">${esc(USERNAME)}'s GitHub Stats</text>
  ${rowsMarkup}

  <g transform="translate(408, 104)">
    <circle cx="0" cy="0" r="${r}" stroke="${THEME.border}" stroke-width="7" fill="none" />
    <circle cx="0" cy="0" r="${r}" stroke="${THEME.accent}" stroke-width="7" stroke-linecap="round" fill="none"
      stroke-dasharray="${circ.toFixed(2)}" stroke-dashoffset="${dashOffset}" transform="rotate(-90)" />
    <text x="0" y="2" text-anchor="middle" class="ring-num">${esc(fmtNum(totalYear))}</text>
    <text x="0" y="18" text-anchor="middle" class="ring-sub">CONTRIBS</text>
    <text x="0" y="61" text-anchor="middle" class="ring-cap">Last 12 months</text>
  </g>
</svg>
`;
}

function buildTopLanguagesSvg(user) {
  const langTotals = new Map();
  for (const repo of user.repositories.nodes) {
    for (const edge of repo.languages.edges) {
      const name = edge.node.name;
      const prev = langTotals.get(name) || { size: 0, color: edge.node.color || THEME.accent };
      prev.size += edge.size;
      langTotals.set(name, prev);
    }
  }

  const sorted = [...langTotals.entries()].sort((a, b) => b[1].size - a[1].size);
  const top = sorted.slice(0, 6);
  const totalTopBytes = top.reduce((sum, [, v]) => sum + v.size, 0) || 1;
  const totalAllBytes = sorted.reduce((sum, [, v]) => sum + v.size, 0) || 1;

  const barWidth = 447;
  let offsetX = 0;
  const barSegments = top
    .map(([name, info], idx) => {
      const segW =
        idx === top.length - 1
          ? Math.max(0, barWidth - offsetX)
          : (info.size / totalTopBytes) * barWidth;
      const rect = `<rect x="${offsetX.toFixed(2)}" y="0" width="${segW.toFixed(2)}" height="10" fill="${esc(info.color)}" />`;
      offsetX += segW;
      return rect;
    })
    .join("");

  const legendItems = top
    .map(([name, info], idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = 24 + col * 228;
      const y = 96 + row * 28;
      const pct = ((info.size / totalAllBytes) * 100).toFixed(1);
      return `
  <g transform="translate(${x}, ${y})">
    <circle cx="5" cy="-4" r="5" fill="${esc(info.color)}" />
    <text x="18" y="0" class="lang-name">${esc(name)}</text>
    <text x="206" y="0" text-anchor="end" class="lang-pct">${pct}%</text>
  </g>`;
    })
    .join("");

  return `<svg width="495" height="195" viewBox="0 0 495 195" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Most Used Languages">
  <defs>
    <clipPath id="bar-clip">
      <rect x="0" y="0" width="${barWidth}" height="10" rx="5" />
    </clipPath>
  </defs>
  <style>
    .title { font: 700 17px 'Segoe UI', Ubuntu, -apple-system, BlinkMacSystemFont, sans-serif; fill: ${THEME.accent}; }
    .lang-name { font: 600 13px 'Segoe UI', Ubuntu, -apple-system, BlinkMacSystemFont, sans-serif; fill: ${THEME.textSecondary}; }
    .lang-pct { font: 600 12.5px 'Segoe UI', Ubuntu, -apple-system, BlinkMacSystemFont, sans-serif; fill: ${THEME.textMuted}; }
    .footer { font: 500 11px 'Segoe UI', Ubuntu, -apple-system, BlinkMacSystemFont, sans-serif; fill: ${THEME.textMuted}; }
  </style>

  <rect x="0.5" y="0.5" width="494" height="194" rx="8" fill="${THEME.bg}" stroke="${THEME.border}" />
  <text x="24" y="34" class="title">Most Used Languages</text>

  <g transform="translate(24, 52)" clip-path="url(#bar-clip)">
    <rect x="0" y="0" width="${barWidth}" height="10" fill="${THEME.border}" />
    ${barSegments}
  </g>

  ${legendItems}

  <text x="24" y="177" class="footer">Across ${user.repositories.totalCount} public repositories</text>
</svg>
`;
}

function buildActivityGraphSvg(user) {
  const allDays = user.contributionsCollection.contributionCalendar.weeks.flatMap(
    (w) => w.contributionDays
  );
  const days = allDays.slice(-30);
  const sum30 = days.reduce((s, d) => s + d.contributionCount, 0);
  const maxVal = Math.max(4, ...days.map((d) => d.contributionCount));
  // Round Y-axis max up to a clean step
  const yStep = maxVal <= 8 ? 2 : maxVal <= 20 ? 5 : Math.ceil(maxVal / 4 / 5) * 5;
  const yMax = Math.ceil(maxVal / yStep) * yStep;

  const W = 860;
  const H = 240;
  const padL = 52;
  const padR = 28;
  const padT = 62;
  const padB = 42;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const pts = days.map((d, i) => {
    const x = padL + (days.length > 1 ? (i / (days.length - 1)) * plotW : 0);
    const y = padT + plotH - (d.contributionCount / yMax) * plotH;
    return { x, y, ...d };
  });

  // Monotone cubic Hermite spline (Fritsch-Carlson): smooth without overshooting baseline or peaks
  let linePath = "";
  if (pts.length > 1) {
    const n = pts.length;
    const dx = [];
    const dy = [];
    const slopes = [];
    for (let i = 0; i < n - 1; i++) {
      dx.push(pts[i + 1].x - pts[i].x);
      dy.push(pts[i + 1].y - pts[i].y);
      slopes.push(dy[i] / dx[i]);
    }
    const tangents = new Array(n).fill(0);
    tangents[0] = slopes[0];
    tangents[n - 1] = slopes[n - 2];
    for (let i = 1; i < n - 1; i++) {
      if (slopes[i - 1] * slopes[i] <= 0) {
        tangents[i] = 0;
      } else {
        tangents[i] = (slopes[i - 1] + slopes[i]) / 2;
      }
    }
    for (let i = 0; i < n - 1; i++) {
      if (Math.abs(slopes[i]) < 1e-9) {
        tangents[i] = 0;
        tangents[i + 1] = 0;
      } else {
        const a = tangents[i] / slopes[i];
        const b = tangents[i + 1] / slopes[i];
        const h = Math.hypot(a, b);
        if (h > 3) {
          const t = 3 / h;
          tangents[i] = t * a * slopes[i];
          tangents[i + 1] = t * b * slopes[i];
        }
      }
    }
    linePath = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 0; i < n - 1; i++) {
      const h = dx[i] / 3;
      const cp1x = pts[i].x + h;
      const cp1y = pts[i].y + tangents[i] * h;
      const cp2x = pts[i + 1].x - h;
      const cp2y = pts[i + 1].y - tangents[i + 1] * h;
      linePath += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${pts[i + 1].x.toFixed(1)} ${pts[i + 1].y.toFixed(1)}`;
    }
  }

  const areaPath = pts.length
    ? `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
    : "";

  const yTicks = [];
  for (let v = 0; v <= yMax; v += yStep) {
    const y = padT + plotH - (v / yMax) * plotH;
    yTicks.push(`
  <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="${THEME.grid}" stroke-dasharray="${v === 0 ? "0" : "4 4"}" />
  <text x="${padL - 10}" y="${(y + 4).toFixed(1)}" text-anchor="end" class="axis">${v}</text>`);
  }

  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const fmtDate = (iso) => {
    const [, m, d] = iso.split("-");
    return `${months[Number(m) - 1]} ${Number(d)}`;
  };

  const xTicks = pts
    .filter((_, i) => i === 0 || i === pts.length - 1 || i % 5 === 0)
    .map(
      (p) =>
        `<text x="${p.x.toFixed(1)}" y="${H - 16}" text-anchor="middle" class="axis">${esc(fmtDate(p.date))}</text>`
    )
    .join("\n  ");

  const dots = pts
    .filter((p) => p.contributionCount > 0)
    .map(
      (p) =>
        `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3.6" fill="${THEME.bg}" stroke="${THEME.accent}" stroke-width="2"><title>${esc(p.date)}: ${p.contributionCount}</title></circle>`
    )
    .join("\n  ");

  const peak = Math.max(0, ...days.map((d) => d.contributionCount));

  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Contribution Activity Graph">
  <defs>
    <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${THEME.accent}" stop-opacity="0.34" />
      <stop offset="100%" stop-color="${THEME.accent}" stop-opacity="0.01" />
    </linearGradient>
  </defs>
  <style>
    .title { font: 700 17px 'Segoe UI', Ubuntu, -apple-system, BlinkMacSystemFont, sans-serif; fill: ${THEME.accent}; }
    .meta { font: 600 12px 'Segoe UI', Ubuntu, -apple-system, BlinkMacSystemFont, sans-serif; fill: ${THEME.textMuted}; }
    .axis { font: 500 11px 'Segoe UI', Ubuntu, -apple-system, BlinkMacSystemFont, sans-serif; fill: ${THEME.textMuted}; }
  </style>

  <rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="8" fill="${THEME.bg}" stroke="${THEME.border}" />
  <text x="24" y="34" class="title">${esc(USERNAME)}'s Contribution Activity (Last 30 Days)</text>
  <text x="${W - 28}" y="34" text-anchor="end" class="meta">${fmtNum(sum30)} contributions · peak ${peak}/day</text>

  ${yTicks.join("")}
  <path d="${areaPath}" fill="url(#areaGrad)" />
  <path d="${linePath}" fill="none" stroke="${THEME.accent}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
  ${dots}
  ${xTicks}
</svg>
`;
}

async function main() {
  const user = await fetchProfileData();
  const outDir = join(process.cwd(), "assets");
  mkdirSync(outDir, { recursive: true });

  writeFileSync(join(outDir, "github-stats.svg"), buildStatsSvg(user), "utf8");
  writeFileSync(join(outDir, "top-languages.svg"), buildTopLanguagesSvg(user), "utf8");
  writeFileSync(join(outDir, "activity-graph.svg"), buildActivityGraphSvg(user), "utf8");

  console.log(`Generated SVG cards for ${USERNAME} in ${outDir}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
