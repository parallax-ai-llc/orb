export const config = { runtime: 'edge' };

const BOT = /twitterbot|facebookexternalhit|linkedinbot|slackbot|telegrambot|whatsapp|discordbot|redditbot|googlebot/i;
const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Share link for a country brief: crawlers get a preview card, people go to the app. */
export default function handler(request: Request): Response {
  const url = new URL(request.url);
  const code = /^[a-z]{2}$/i.test(url.searchParams.get('c') ?? '') ? url.searchParams.get('c')!.toUpperCase() : '';
  const app = `${url.origin}/${code ? `?c=${code}` : ''}`;
  if (!BOT.test(request.headers.get('user-agent') ?? '')) return Response.redirect(app, 302);

  const country = code ? (new Intl.DisplayNames(['en'], { type: 'region' }).of(code) ?? code) : 'Global';
  const title = escapeHtml(`${country} Intelligence Brief | Orb`);
  const description = escapeHtml(`Live instability analysis for ${country}: country instability index, military posture and threat classification from open sources.`);
  const image = `${url.origin}/favico/og-image.png`;
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<title>${title}</title>
<meta name="description" content="${description}"/>
<meta property="og:type" content="article"/>
<meta property="og:site_name" content="Orb"/>
<meta property="og:title" content="${title}"/>
<meta property="og:description" content="${description}"/>
<meta property="og:image" content="${image}"/>
<meta property="og:url" content="${escapeHtml(app)}"/>
<meta name="twitter:card" content="summary_large_image"/>
<meta name="twitter:title" content="${title}"/>
<meta name="twitter:description" content="${description}"/>
<meta name="twitter:image" content="${image}"/>
<link rel="canonical" href="${escapeHtml(app)}"/>
</head>
<body><h1>${title}</h1><p>${description}</p><p><a href="${escapeHtml(app)}">Open Orb</a></p></body>
</html>`;
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300' } });
}
