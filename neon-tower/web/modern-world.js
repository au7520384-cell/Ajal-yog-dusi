/* Modern shaft and platform skin. This file intentionally changes rendering only. */
(function () {
  "use strict";
  const stockPlatformBody = drawPlatformBody;
  const stockPlatforms = drawPlatforms;
  const wallCache = new Map();
  const platformCache = new Map();
  const MAX_WALLS = 7;
  const MAX_PLATFORMS = 72;

  function seeded(a, b, c) {
    const value = Math.sin(a * 127.1 + b * 311.7 + (c || 0) * 74.73) * 43758.5453123;
    return value - Math.floor(value);
  }
  function rgb(hex) {
    let h = typeof hex === "string" ? hex.replace("#", "") : "243645";
    if (h.length === 3) h = h.split("").map(v => v + v).join("");
    const n = parseInt(h, 16);
    return Number.isFinite(n) ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : [36, 54, 69];
  }
  function color(r, g, b, a) {
    return "rgba(" + Math.round(r) + "," + Math.round(g) + "," + Math.round(b) + "," + (a === undefined ? 1 : a) + ")";
  }
  function remember(cache, key, value, maximum) {
    if (cache.size >= maximum) cache.delete(cache.keys().next().value);
    cache.set(key, value);
    return value;
  }

  /* Project staggered brick courses around the inside of a cylinder. The
     narrow bricks at the edges and bowed mortar lines provide real depth
     cues without introducing a second renderer or altering world geometry. */
  function shaftTile(theme, width) {
    const themeKey = theme.name || theme.brick || "ice";
    const cacheKey = Math.ceil(width) + "|" + themeKey;
    if (wallCache.has(cacheKey)) return wallCache.get(cacheKey);
    const tile = document.createElement("canvas");
    tile.width = Math.ceil(width);
    const rowHeight = Math.max(24, Math.min(31, width / 15));
    tile.height = Math.ceil(rowHeight * 6);
    const g = tile.getContext("2d");
    const radius = width / 2;
    const columns = Math.max(15, Math.ceil(width / 33));
    const bow = Math.min(25, width * 0.055);
    const tint = rgb(theme.brick || "#172a37");
    const base = [24 + tint[0] * .23, 31 + tint[1] * .21, 36 + tint[2] * .2];
    g.fillStyle = "#080f16";
    g.fillRect(0, 0, width, tile.height);
    for (let row = -2; row < 10; row++) {
      const shift = (row & 1) ? .5 : 0;
      for (let col = -1; col <= columns; col++) {
        const theta0 = Math.max(-Math.PI / 2, ((col + shift) / columns - .5) * Math.PI);
        const theta1 = Math.min(Math.PI / 2, ((col + shift + 1) / columns - .5) * Math.PI);
        if (theta1 <= theta0) continue;
        const x0 = radius + Math.sin(theta0) * radius;
        const x1 = radius + Math.sin(theta1) * radius;
        if (x1 - x0 < 2) continue;
        const y0 = row * rowHeight + bow * Math.cos(theta0);
        const y1 = row * rowHeight + bow * Math.cos(theta1);
        const variation = (seeded(row, col, 4) - .5) * 17;
        const edgeShade = .57 + Math.cos((theta0 + theta1) / 2) * .43;
        const rr = Math.max(11, (base[0] + variation) * edgeShade);
        const gg = Math.max(16, (base[1] + variation) * edgeShade);
        const bb = Math.max(20, (base[2] + variation) * edgeShade);
        const bevel = g.createLinearGradient(0, Math.min(y0, y1), 0, Math.max(y0, y1) + rowHeight);
        bevel.addColorStop(0, color(rr + 8, gg + 9, bb + 10));
        bevel.addColorStop(.15, color(rr + 1, gg + 2, bb + 3));
        bevel.addColorStop(.84, color(rr - 1, gg - 2, bb - 2));
        bevel.addColorStop(1, color(rr - 8, gg - 8, bb - 8));
        g.beginPath();
        g.moveTo(x0 + 1, y0 + 1);
        g.lineTo(x1 - 1, y1 + 1);
        g.lineTo(x1 - 1, y1 + rowHeight - 2);
        g.lineTo(x0 + 1, y0 + rowHeight - 2);
        g.closePath();
        g.fillStyle = bevel;
        g.fill();
        g.save();
        g.clip();
        // Fine aggregate, chips, stone veins and surface pits are baked once.
        const count = Math.max(10, Math.floor((x1 - x0) * .6));
        for (let speck = 0; speck < count; speck++) {
          const rx = x0 + seeded(row * 19 + speck, col, 5) * (x1 - x0);
          const ry = Math.min(y0, y1) + seeded(row, col * 31 + speck, 9) * (rowHeight + Math.abs(y1 - y0));
          const bright = speck % 4 === 0;
          g.fillStyle = bright ? "rgba(176,191,193,.065)" : "rgba(0,0,0,.16)";
          g.fillRect(rx, ry, .6 + seeded(row, speck, col) * 2.2, .5 + seeded(speck, col, row) * 1.2);
        }
        if (seeded(row, col, 10) > .68) {
          const mx = (x0 + x1) / 2;
          g.strokeStyle = "rgba(0,0,0,.2)";
          g.lineWidth = .65;
          g.beginPath();
          g.moveTo(mx - 3, y0 + 3);
          g.lineTo(mx + 1, y0 + rowHeight * .35);
          g.lineTo(mx - 2, y0 + rowHeight * .52);
          g.lineTo(mx + 4, y0 + rowHeight - 2);
          g.stroke();
        }
        g.restore();
        g.beginPath();
        g.moveTo(x0 + 2, y0 + 1.5);
        g.lineTo(x1 - 2, y1 + 1.5);
        g.strokeStyle = "rgba(176,191,192,.105)";
        g.lineWidth = .75;
        g.stroke();
      }
    }
    return remember(wallCache, cacheKey, tile, MAX_WALLS);
  }

  const pierCache = new Map();
  let lastMasonryTheme = '';
  // Solid, lit masonry piers mark the existing 35px wall-bounce boundaries.
  // The same texture continues behind a zoomed-out canvas, filling its margins.
  function pierTile(theme) {
    const key = theme.name || theme.brick || 'stone';
    if (pierCache.has(key)) return pierCache.get(key);
    const tile = document.createElement('canvas'); tile.width = 88; tile.height = 112;
    const g = tile.getContext('2d'), tint = rgb(theme.brick || '#243441');
    g.fillStyle = '#101923';g.fillRect(0,0,88,112);
    for(let row = -1; row < 5; row++) for(let col = -1; col < 3; col++) {
      const x = col * 44 + (row % 2 ? 22 : 0), y = row * 28;
      const v = (seeded(row,col,31)-.5)*16;
      const r = 57+tint[0]*.16+v, b = 63+tint[2]*.19+v, green = 62+tint[1]*.17+v;
      const face = g.createLinearGradient(x,y,x+40,y+25);
      face.addColorStop(0,color(r+12,green+13,b+14));
      face.addColorStop(.2,color(r+3,green+4,b+5));
      face.addColorStop(.85,color(r-4,green-4,b-4));
      face.addColorStop(1,color(r-14,green-13,b-12));
      g.fillStyle=face;g.fillRect(x+1,y+1,41,25);
      g.fillStyle='rgba(186,204,211,.24)';g.fillRect(x+2,y+1,39,1);
      g.fillStyle='rgba(0,0,0,.36)';g.fillRect(x+2,y+25,40,1);g.fillRect(x+41,y+2,1,23);
      for(let i=0;i<34;i++){
        g.fillStyle=i%3?'rgba(0,0,0,.12)':'rgba(215,225,216,.12)';
        g.fillRect(x+3+seeded(i,row,col)*37,y+3+seeded(col,i,row)*20,.6+seeded(row,col,i)*1.4,.7);
      }
    }
    return remember(pierCache,key,tile,MAX_WALLS);
  }
  function drawWallPiers(theme,width,height) {
    const tile=pierTile(theme),offset=-(((cameraY||0)*.83)%tile.height);
    for(const x of [0,width-35]) {
      ctx.save();ctx.beginPath();ctx.rect(x,0,35,height);ctx.clip();
      for(let y=offset-tile.height;y<height+tile.height;y+=tile.height)ctx.drawImage(tile,x,y);
      const edge=ctx.createLinearGradient(x,0,x+35,0);
      if(x===0){edge.addColorStop(0,'rgba(0,0,0,.34)');edge.addColorStop(.7,'rgba(0,0,0,0)');edge.addColorStop(1,'rgba(0,0,0,.3)');}
      else{edge.addColorStop(0,'rgba(0,0,0,.3)');edge.addColorStop(.3,'rgba(0,0,0,0)');edge.addColorStop(1,'rgba(0,0,0,.34)');}
      ctx.fillStyle=edge;ctx.fillRect(x,0,35,height);ctx.restore();
    }
    ctx.fillStyle='rgba(0,0,0,.55)';ctx.fillRect(34,0,2,height);ctx.fillRect(width-36,0,2,height);
    const key=theme.name||theme.brick||'stone';
    if(lastMasonryTheme!==key){
      const wrap=document.getElementById('game-wrap');
      if(wrap)wrap.style.setProperty('--tower-masonry','url("'+tile.toDataURL()+'")');
      lastMasonryTheme=key;
    }
  }

  drawParallaxSky = function () {};
  drawWall = function () {
    const width = VIEW_W, height = VIEW_H;
    const theme = getPlatformTheme(highestFloor || 0);
    const tile = shaftTile(theme, width);
    const offset = -(((cameraY || 0) * .83) % tile.height);
    ctx.save();
    ctx.fillStyle = "#08111a";
    ctx.fillRect(0, 0, width, height);
    for (let y = offset - tile.height; y < height + tile.height; y += tile.height) ctx.drawImage(tile, 0, y, width, tile.height);

    const depth = ctx.createLinearGradient(0, 0, width, 0);
    depth.addColorStop(0, "rgba(0,2,8,.48)");
    depth.addColorStop(.09, "rgba(0,4,10,.30)");
    depth.addColorStop(.25, "rgba(0,8,17,.08)");
    depth.addColorStop(.5, "rgba(16,32,44,.04)");
    depth.addColorStop(.75, "rgba(0,8,17,.08)");
    depth.addColorStop(.91, "rgba(0,4,10,.30)");
    depth.addColorStop(1, "rgba(0,2,8,.48)");
    ctx.fillStyle = depth;
    ctx.fillRect(0, 0, width, height);

    // The two darker wall returns wrap toward the viewer at the sides.
    for (const side of [-1, 1]) {
      const edge = side < 0 ? 0 : width;
      const inward = side < 0 ? 1 : -1;
      ctx.beginPath();
      ctx.moveTo(edge, 0);
      ctx.lineTo(edge + inward * width * .09, 0);
      ctx.quadraticCurveTo(edge + inward * width * .19, height * .5, edge + inward * width * .09, height);
      ctx.lineTo(edge, height);
      ctx.closePath();
      const shade = ctx.createLinearGradient(edge, 0, edge + inward * width * .19, 0);
      shade.addColorStop(0, "rgba(0,4,12,.8)");
      shade.addColorStop(.8, "rgba(6,15,26,.2)");
      shade.addColorStop(1, "rgba(8,20,30,.025)");
      ctx.fillStyle = shade;
      ctx.fill();
    }

    drawWallPiers(theme,width,height);

    const atmosphere = ctx.createRadialGradient(width * .53, -65, 5, width * .53, 0, Math.max(width * .9, 480));
    atmosphere.addColorStop(0, "rgba(37,147,199,.2)");
    atmosphere.addColorStop(.45, "rgba(16,75,108,.065)");
    atmosphere.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = atmosphere;
    ctx.fillRect(0, 0, width, height);
    const fog = ctx.createLinearGradient(0, 0, 0, Math.min(height, 180));
    fog.addColorStop(0, "rgba(11,34,50,.55)");
    fog.addColorStop(.7, "rgba(16,49,64,.045)");
    fog.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = fog;
    ctx.fillRect(0, 0, width, 180);

    const time = performance.now() * .001;
    for (let i = 0; i < 21; i++) {
      const x = 28 + seeded(i, 17, 3) * (width - 56) + Math.sin(time * .18 + i) * 7;
      const y = ((seeded(i, 5, 9) * height - time * (2 + seeded(i, 2, 8) * 4) - (cameraY || 0) * .11) % height + height) % height;
      const alpha = .1 + (Math.sin(time * .5 + i * 1.7) * .5 + .5) * .14;
      ctx.fillStyle = "rgba(158,221,243," + alpha + ")";
      ctx.fillRect(x, y, .65 + seeded(i, 2, 5), .65 + seeded(i, 2, 5));
    }
    ctx.restore();
  };

  function drawRivet(g, x, y, warm) {
    g.fillStyle = "rgba(0,0,0,.65)";
    g.beginPath(); g.arc(x, y, 2.1, 0, Math.PI * 2); g.fill();
    g.fillStyle = warm ? "#a18452" : "#8a9eac";
    g.beginPath(); g.arc(x, y - .25, 1.25, 0, Math.PI * 2); g.fill();
    g.fillStyle = "rgba(238,250,255,.46)";
    g.fillRect(x - .6, y - 1, 1, .6);
  }

  function modernPlatformSprite(w, h, type, warning) {
    const key = Math.round(w) + "|" + h + "|" + type + "|" + warning;
    if (platformCache.has(key)) return platformCache.get(key);
    const cv = document.createElement("canvas");
    cv.width = Math.ceil(w + 12); cv.height = Math.ceil(h + 12);
    const g = cv.getContext("2d");
    g.translate(4, 3);
    const warm = type === "bronze";
    const stone = type === "stone";
    const blue = type === "blue";
    const colors = stone ? ["#9ba3a5", "#737b7d", "#4c555b"] : warm ? ["#b58a53", "#6c4d2d", "#382c21"] : blue ? ["#4b839d", "#23536e", "#142e45"] : ["#929fa8", "#505f6a", "#273640"];

    g.fillStyle = "rgba(0,0,0,.5)";
    g.beginPath();g.moveTo(1, h);g.lineTo(w, h);g.lineTo(w + 5, h + 5);g.lineTo(6, h + 5);g.closePath();g.fill();
    const body = g.createLinearGradient(0, 0, 0, h);
    body.addColorStop(0, colors[0]);body.addColorStop(.17, colors[1]);body.addColorStop(.78, colors[1]);body.addColorStop(1, colors[2]);
    g.fillStyle = body;g.fillRect(0, 0, w, h);
    g.strokeStyle = "rgba(4,10,16,.9)";g.lineWidth = 1;g.strokeRect(.5, .5, w - 1, h - 1);

    if (stone) {
      for (let i = 0; i < Math.ceil(w * 1.1); i++) {
        g.fillStyle = i % 4 === 0 ? "rgba(239,245,240,.18)" : "rgba(15,24,25,.18)";
        g.fillRect(seeded(i, 13, w) * w, seeded(i, 21, h) * h, .8 + seeded(i, 5, 7) * 2, .6 + seeded(i, 8, 2));
      }
      for (const fraction of [.32, .71]) {
        const x = w * fraction;
        g.strokeStyle = "rgba(18,27,30,.6)";g.lineWidth = 1;
        g.beginPath();g.moveTo(x, 0);g.lineTo(x - 4, h * .3);g.lineTo(x + 2, h * .52);g.lineTo(x - 5, h);g.moveTo(x + 2, h * .52);g.lineTo(x + 12, h * .42);g.stroke();
      }
    } else if (type === "perforated") {
      for (let row = 0; row < 2; row++) for (let x = 7 + (row ? 4 : 0); x < w - 5; x += 9) {
        const y = 8 + row * 8;
        g.fillStyle = "rgba(4,10,16,.9)";g.beginPath();g.ellipse(x, y, 1.8, 2.05, 0, 0, Math.PI * 2);g.fill();
        g.strokeStyle = "rgba(200,223,232,.22)";g.lineWidth = .7;g.beginPath();g.arc(x, y + .35, 2.05, .1, Math.PI);g.stroke();
      }
      g.fillStyle = "rgba(16,26,34,.4)";g.fillRect(4, 6, Math.min(47, w * .4), h - 10);
    } else {
      for (let i = 0; i < Math.ceil(w / 18); i++) {
        const x = 7 + seeded(i, w, 2) * (w - 14),y = 5 + seeded(i, h, 8) * (h - 10);
        g.strokeStyle = i % 2 ? "rgba(234,242,233,.065)" : "rgba(2,12,18,.17)";g.lineWidth = .55;
        g.beginPath();g.moveTo(x, y);g.lineTo(Math.min(w - 5, x + 8 + seeded(i, 4, 1) * 9), y - 1);g.stroke();
      }
      g.fillStyle = "rgba(0,0,0,.23)";g.fillRect(3, h - 6, w - 6, 2);
      if (blue) {
        for (let x = 34; x < w - 12; x += 44) {g.strokeStyle = "rgba(109,183,213,.35)";g.lineWidth = 1;g.strokeRect(x, 6, Math.min(35, w - x - 8), h - 13);}
      }
    }

    const bevel = g.createLinearGradient(0, 0, 0, 5);
    bevel.addColorStop(0, stone ? "#c2c9c8" : warm ? "#e0b47a" : blue ? "#7dc2d6" : "#ccd5d7");
    bevel.addColorStop(1, "rgba(154,184,197,0)");
    g.fillStyle = bevel;g.fillRect(1, 1, w - 2, 4);
    g.fillStyle = "rgba(239,250,255,.35)";g.fillRect(2, 1, w - 4, .75);
    g.fillStyle = "rgba(7,13,19,.55)";g.fillRect(w - 3, 3, 2, h - 5);
    if (!stone) {
      drawRivet(g, 7, 5.5, warm);drawRivet(g, w - 8, 5.5, warm);
      drawRivet(g, 7, h - 4, warm);drawRivet(g, w - 8, h - 4, warm);
    }
    if (warning) {
      g.save();g.beginPath();g.rect(2, h - 5, w - 4, 3);g.clip();
      g.fillStyle = "#c49239";g.fillRect(2, h - 5, w - 4, 3);
      g.strokeStyle = "#252a25";g.lineWidth = 5;
      for (let x = -6; x < w + 10; x += 12) {g.beginPath();g.moveTo(x, h - 6);g.lineTo(x + 7, h);g.stroke();}
      g.restore();
    }
    return remember(platformCache, key, cv, MAX_PLATFORMS);
  }

  drawPlatformBody = function (x, y, w, h, theme, platform) {
    const p = platform || {floor:0};
    if (p.floor >= 50) {
      // All sixty existing zones keep their deliberately different materials,
      // shapes and silhouettes. Add only small metal edge highlights.
      stockPlatformBody(x, y, w, h, theme, platform);
      return;
    }
    const type = p.alert ? "stone" : ["blue", "bronze", "perforated", "stone"][Math.abs(p.floor || 0) % 4];
    const sprite = modernPlatformSprite(w, h, type, !!p.alert);
    ctx.drawImage(sprite, x - 4, y - 3);
  };

  drawPlatforms = function () {
    stockPlatforms();
    // Gold boost platforms retain the stock color and mechanics. These bevels
    // sit inside its original body, leaving pickups and floor labels untouched.
    ctx.save();
    for (const p of platforms) {
      if (!p.isGold) continue;
      const y = p.y - cameraY,x = p.x + (p.shakeX || 0);
      if (y < -35 || y > VIEW_H + 35) continue;
      const light = ctx.createLinearGradient(0, y, 0, y + p.h);
      light.addColorStop(0, "rgba(255,233,158,.75)");
      light.addColorStop(.18, "rgba(255,217,94,.12)");
      light.addColorStop(.8, "rgba(95,51,0,.05)");
      light.addColorStop(1, "rgba(66,34,0,.55)");
      ctx.fillStyle = light;ctx.fillRect(x + 1, y + 1, p.w - 2, 4);
      ctx.fillStyle = "rgba(75,38,0,.6)";ctx.fillRect(x + 1, y + p.h - 4, p.w - 2, 3);
      ctx.fillStyle = "rgba(255,228,147,.65)";ctx.fillRect(x + 1, y + 1, p.w - 2, .8);
      ctx.fillStyle = "rgba(85,48,4,.5)";ctx.fillRect(x + p.w - 3, y + 4, 2, p.h - 7);
      for (const rx of [x + 7,x + p.w - 8]) {ctx.fillStyle = "#634b1d";ctx.beginPath();ctx.arc(rx,y+p.h-5,1.8,0,Math.PI*2);ctx.fill();ctx.fillStyle = "#e2bb57";ctx.beginPath();ctx.arc(rx,y+p.h-5.4,1.1,0,Math.PI*2);ctx.fill();}
    }
    ctx.restore();
  };

  window.__modernWorld = Object.freeze({version:2, clearCaches:function(){wallCache.clear();platformCache.clear();pierCache.clear();lastMasonryTheme='';}});
})();
