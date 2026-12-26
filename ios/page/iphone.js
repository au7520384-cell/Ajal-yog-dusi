/* What only the iPhone app needs, run before the page's own scripts (tools/build_ios.sh). */
(function () {
  "use strict";
  var H = document.documentElement; H.classList.add("ios");
  /* which end has the camera: landscape with the angle 90 = the phone's top (the camera) at the left, -90 / 270 = at the right */
  var side = function () {
    var a = typeof window.orientation === "number" ? window.orientation : (screen.orientation && screen.orientation.angle) || 90;
    var d = document.createElement("div"); d.style.cssText = "position:fixed;visibility:hidden;width:env(safe-area-inset-left,0px);height:0"; H.appendChild(d); var w = d.getBoundingClientRect().width; d.remove();
    H.classList.toggle("ios-ins", w > 30); H.classList.toggle("isl-r", w > 30 && (a === -90 || a === 270));
  };
  side(); document.addEventListener("DOMContentLoaded", side); addEventListener("load", side); addEventListener("orientationchange", function () { side(); setTimeout(side, 400); }); addEventListener("resize", side);
  /* cqw / cqh inside a zoomed box: does this iOS count the zoom twice, for the lengths and for the font sizes? (tools/ios_cq.py wrote the page's rules so that they are multiplied by these) */
  (function () {
    var b = document.createElement("div"), w = function (n) { return b.querySelector(n).getBoundingClientRect().width; }; b.style.cssText = "position:fixed;left:0;top:0;width:400px;height:300px;zoom:.5;visibility:hidden";
    b.innerHTML = '<div style="position:absolute;inset:0;container-type:size"><i style="position:absolute;width:100cqw"></i><b style="position:absolute;font:10cqw/1 monospace">XXXX</b><u style="position:absolute;font:40px/1 monospace">XXXX</u></div>';
    H.appendChild(b); var l = w("div") / w("i") > 1.5, f = w("u") / w("b") > 1.5; b.remove();
    H.style.setProperty("--cql", l ? "calc(1/var(--uiz,1))" : "1"); H.style.setProperty("--cqf", f ? "calc(1/var(--uiz,1))" : "1"); H.style.setProperty("--cqr", f && !l ? "calc(1/var(--uiz,1))" : "1"); window.__cq = { len: l, font: f };
  })();
  /* canvas: iOS paints the glow of a text filled with a GRADIENT as a blurred block over it ("BREAK SHOT", "NICE!": the simulator's pictures, Dec 25). So the glow is painted with one colour first (the same letters, the same glow)
     and the gradient letters over it without a glow. Only such a text is touched. */
  var P = window.CanvasRenderingContext2D && CanvasRenderingContext2D.prototype; if (!P) return;
  var grad = function (s) { return typeof s === "object" && s !== null; }, glow = function (c) { return c.shadowBlur > 0 || c.shadowOffsetX || c.shadowOffsetY; };
  ["fill", "stroke"].forEach(function (k) {
    var draw = P[k + "Text"], style = k + "Style";
    P[k + "Text"] = function () {
      var s = this[style]; if (!grad(s) || !glow(this)) return draw.apply(this, arguments);
      var b = this.shadowBlur, x = this.shadowOffsetX, y = this.shadowOffsetY;
      this[style] = "#fff"; draw.apply(this, arguments);
      this[style] = s; this.shadowBlur = 0; this.shadowOffsetX = 0; this.shadowOffsetY = 0; draw.apply(this, arguments);
      this.shadowBlur = b; this.shadowOffsetX = x; this.shadowOffsetY = y;
    };
  });
})();
