// Draws the stamped card as a picture to save or send. It always uses the light colours, whatever the reader's theme is.
const W = 1080, H = 1350;
const DISPLAY = 'Hahmlet, "Apple SD Gothic Neo", "Malgun Gothic", serif', TEXT = '"IBM Plex Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
const INK = '#2f2a3a', SOFT = '#5f576e', EDGE = '#e2dbe9', LAND = '#f6f2f9', LINE = '#b3a7c4', SEAL = '#b04f69';
const TONE = { F: ['#f8c3cd', '#cf6f88'], M: ['#b5d7f2', '#5890c0'] };

/** Breaks a sentence between words, the way the card does. */
function wrap(c, text, width) {
  const lines = [''];
  for (const word of text.split(' ')) {
    const longer = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
    if (c.measureText(longer).width <= width || !lines.at(-1)) lines[lines.length - 1] = longer; else lines.push(word);
  }
  return lines;
}
const mix = (a, b, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');

/**
 * card: { name, gender, made, seal: [letters], facts: [sentences], ranks: { region: rank }, where: caption under the map, source }
 * map: data/map.json. Resolves to a PNG blob.
 */
export async function drawPicture(card, map) {
  const words = [card.name, card.made, ...card.facts, card.where, card.source, 'K-Namer 이름 지도'].join('');
  const fonts = Promise.all([document.fonts.load('800 100px Hahmlet', card.name + card.seal.join('') + 'K-Namer 이름 지도'), document.fonts.load('400 32px "IBM Plex Sans KR"', words), document.fonts.load('500 32px "IBM Plex Sans KR"', words)]);
  await Promise.race([fonts, new Promise(r => setTimeout(r, 2500))]).catch(() => {});
  const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H }), c = canvas.getContext('2d');
  const [tone, deep] = TONE[card.gender], left = 112;

  // paper with the same double edge as the card
  c.fillStyle = '#d6ece6'; c.fillRect(0, 0, W, H);
  c.fillStyle = '#ffffff'; c.beginPath(); c.roundRect(40, 40, W - 80, H - 80, 12); c.fill();
  c.strokeStyle = tone; c.lineWidth = 4; c.strokeRect(64, 64, W - 128, H - 128);

  c.fillStyle = INK; c.textBaseline = 'alphabetic';
  c.font = `400 32px ${TEXT}`;
  c.fillText(card.made, left, 160);

  // the seal reads downwards from the right, as a carved one does
  const n = card.seal.length, tall = n > 1 ? 2 : 1, wide = n > 2 ? 2 : 1, side = 180;
  c.save();
  c.translate(W - 106 - side / 2, 106 + side / 2);
  c.rotate(-4 * Math.PI / 180);
  c.fillStyle = SEAL; c.beginPath(); c.roundRect(-side / 2, -side / 2, side, side, 22); c.fill();
  c.fillStyle = '#ffffff'; c.textAlign = 'center'; c.textBaseline = 'middle';
  const cell = [side * 0.86 / wide, side * 0.86 / tall];
  c.font = `800 ${n === 1 ? 126 : n === 2 ? 80 : 74}px ${DISPLAY}`;
  card.seal.forEach((ch, i) => { const col = Math.floor(i / tall), row = i % tall; c.fillText(ch, ((wide - 1) / 2 - col) * cell[0], (row - (tall - 1) / 2) * cell[1] + 4); });
  c.restore();

  // the name, as large as the width allows
  let size = 250;
  do { c.font = `800 ${size}px ${DISPLAY}`; size -= 6; } while (c.measureText(card.name).width > W - 2 * left && size > 60);
  c.fillStyle = INK;
  c.fillText(card.name, left - 6, 538);

  // Korea, with the provinces that love this name
  const box = { x: 500, y: 606, w: 474, h: 516 }, points = Object.values(map).flat(3), xs = points.map(p => p[0]), ys = points.map(p => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const k = Math.min(box.w / (x1 - x0), box.h / (y1 - y0)), ox = box.x + (box.w - k * (x1 - x0)) / 2, oy = box.y + (box.h - k * (y1 - y0)) / 2;
  c.lineWidth = 1.6; c.lineJoin = 'round'; c.strokeStyle = LINE;
  for (const [region, polygons] of Object.entries(map)) {
    const rank = card.ranks[region];
    c.fillStyle = rank ? mix(LAND, mix(tone, deep, 0.35), 0.3 + 0.7 * ((21 - rank) / 20)) : LAND;
    for (const rings of polygons) {
      c.beginPath();
      for (const ring of rings) { ring.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](ox + (x - x0) * k, oy + (y1 - y) * k)); c.closePath(); }
      c.fill('evenodd'); c.stroke();
      const [x, y] = rings[0][0];
      if (x > 13) { c.beginPath(); c.arc(ox + (x - x0) * k, oy + (y1 - y) * k, 5, 0, 7); c.fill(); c.stroke(); } // 독도, too small to see at this scale
    }
  }
  c.fillStyle = SOFT; c.font = `400 26px ${TEXT}`; c.textAlign = 'center';
  wrap(c, card.where, box.w + 20).forEach((line, i) => c.fillText(line, box.x + box.w / 2, box.y + box.h + 44 + i * 36));

  // what is known about it
  c.textAlign = 'left'; c.fillStyle = tone; c.fillRect(left, 616, 72, 8);
  let y = 682;
  card.facts.forEach((fact, i) => {
    c.font = `${i ? 400 : 500} 34px ${TEXT}`; c.fillStyle = INK;
    for (const line of wrap(c, fact, 368)) { c.fillText(line, left, y); y += 48; }
    y += 22;
  });

  c.strokeStyle = EDGE; c.lineWidth = 2; c.beginPath(); c.moveTo(left, 1210); c.lineTo(W - left, 1210); c.stroke();
  c.fillStyle = INK; c.font = `800 30px ${DISPLAY}`; c.fillText('K-Namer 이름 지도', left, 1258);
  c.fillStyle = SOFT; c.font = `400 24px ${TEXT}`; c.textAlign = 'right'; c.fillText(card.source, W - left, 1256);
  return new Promise((done, fail) => canvas.toBlob(b => (b ? done(b) : fail(new Error('picture'))), 'image/png'));
}
