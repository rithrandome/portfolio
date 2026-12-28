"use client";

import { useEffect, useRef } from "react";

/**
 * The page's dot grid, drawn on a canvas instead of as a CSS background so the dots
 * can drift in a slow wave and brighten under the cursor.
 *
 * One fixed canvas covers the window and the grid is offset by the scroll position,
 * so the dots stay locked to the page instead of sliding under it. It sits behind
 * everything, which means the cream bands cover it: the motion shows only in the
 * sections between them.
 *
 * The CSS grid stays in place until this mounts, and for anyone without JavaScript;
 * `data-live-dots` on <html> hides it once the canvas takes over, so the dots are
 * never drawn twice. Visitors who asked their system for less motion, and anyone on
 * a touch screen, get the same grid drawn once and left still.
 */

/** matches the spacing of the CSS grid in globals.css */
const STEP = 15;
/** dots are grouped into this many opacity steps, so each frame is a few fills */
const LEVELS = 55;
/** false keeps the slow wave but stops the dots answering the cursor */
const FOLLOW_CURSOR = true;
const GLOW = 300;
/** how much brighter a dot gets at the centre of the pool */
const GLOW_ALPHA = 0.22;

export function LiveDots() {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const html = document.documentElement;
    const lessMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const hasCursor = window.matchMedia("(pointer: fine)");

    let width = 0;
    let height = 0;
    let originY = 0;
    let heroTop = 0;
    let heroHeight = 0;
    let rgb: [number, number, number] = [42, 36, 29];
    let strongAlpha = 0.1;
    let faintAlpha = 0.045;
    let pointerX = -9999;
    let pointerY = -9999;
    let pointerOn = false;
    let raf = 0;
    let queued = 0;

    const wantsMotion = () => !lessMotion.matches && hasCursor.matches;

    // globals.css keeps the dot colour split into plain numbers for this: a browser
    // returns a composed colour as a hex string, which there is no reliable way to read.
    function readPalette() {
      const style = getComputedStyle(html);
      const channels = style
        .getPropertyValue("--dot-rgb")
        .split(/[\s,]+/)
        .map(Number)
        .filter((n) => !Number.isNaN(n));
      if (channels.length === 3) rgb = [channels[0], channels[1], channels[2]];
      const strong = Number(style.getPropertyValue("--dot-alpha"));
      const faint = Number(style.getPropertyValue("--dot-alpha-faint"));
      if (strong > 0) strongAlpha = strong;
      if (faint > 0) faintAlpha = faint;
    }

    // Where <main> starts, so the grid lines up with the content, and how tall the
    // hero is, so its dots can be stronger and fade out the way the CSS ones did.
    function measure() {
      const main = document.querySelector("main");
      originY = main ? main.getBoundingClientRect().top + window.scrollY : 0;
      const hero = document.getElementById("top");
      if (hero) {
        const box = hero.getBoundingClientRect();
        heroTop = box.top + window.scrollY;
        heroHeight = box.height;
      } else {
        heroTop = 0;
        heroHeight = 0;
      }
    }

    /** 1 across the top of the hero, easing to 0 by its bottom edge */
    function heroBoost(pageY: number) {
      if (heroHeight <= 0) return 0;
      const p = (pageY - heroTop) / heroHeight;
      if (p < 0 || p > 1) return 0;
      return p <= 0.4 ? 1 : 1 - (p - 0.4) / 0.6;
    }

    function draw(now: number) {
      const t = wantsMotion() ? now / 1000 : 0;
      const scrollY = window.scrollY;
      const extra = strongAlpha - faintAlpha;
      const maxAlpha = strongAlpha * 1.8;

      ctx!.clearRect(0, 0, width, height);

      const paths: (Path2D | null)[] = new Array(LEVELS).fill(null);
      const hot: number[] = [];
      const first = ((((originY - scrollY) % STEP) + STEP) % STEP) - STEP;

      for (let y = first; y < height + STEP; y += STEP) {
        const pageY = y + scrollY;
        const base = faintAlpha + extra * heroBoost(pageY);
        for (let x = STEP / 2; x < width + STEP; x += STEP) {
          const wave = Math.sin(x * 0.011 + pageY * 0.013 - t * 0.6);
          const alpha = base * (1 + wave * 0.5);

          if (FOLLOW_CURSOR && pointerOn) {
            const dx = x - pointerX;
            const dy = y - pointerY;
            const dist2 = dx * dx + dy * dy;
            if (dist2 < GLOW * GLOW) {
              // eased so the pool has no visible edge; the dot brightens but keeps
              // its size, which reads as light rather than something moving
              const k = 1 - Math.sqrt(dist2) / GLOW;
              hot.push(x, y, alpha + k * k * k * GLOW_ALPHA, 0.9);
              continue;
            }
          }

          if (alpha < 0.004) continue;
          const level = Math.min(
            LEVELS - 1,
            Math.max(0, Math.round((alpha / maxAlpha) * (LEVELS - 1))),
          );
          let path = paths[level];
          if (!path) {
            path = new Path2D();
            paths[level] = path;
          }
          path.rect(x - 0.9, y - 0.9, 1.8, 1.8);
        }
      }

      for (let level = 0; level < LEVELS; level += 1) {
        const path = paths[level];
        if (!path) continue;
        const alpha = (level / (LEVELS - 1)) * maxAlpha;
        ctx!.fillStyle = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha.toFixed(3)})`;
        ctx!.fill(path);
      }

      // the handful of dots under the cursor are drawn as real circles
      for (let i = 0; i < hot.length; i += 4) {
        ctx!.fillStyle = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${Math.min(hot[i + 2], 0.3).toFixed(3)})`;
        ctx!.beginPath();
        ctx!.arc(hot[i], hot[i + 1], hot[i + 3], 0, Math.PI * 2);
        ctx!.fill();
      }
    }

    /** one redraw on the next frame, for scrolling and other one-off changes */
    function redraw() {
      if (raf || queued) return;
      queued = requestAnimationFrame((now) => {
        queued = 0;
        draw(now);
      });
    }

    function tick(now: number) {
      raf = requestAnimationFrame(tick);
      draw(now);
    }

    function start() {
      if (raf || document.hidden || !wantsMotion()) return;
      raf = requestAnimationFrame(tick);
    }

    function stop() {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    }

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas!.width = Math.round(width * dpr);
      canvas!.height = Math.round(height * dpr);
      // the bitmap is dpr times bigger than the window; without an explicit CSS size
      // the element lays itself out at that bitmap size and everything drawn on it
      // lands dpr times too far from the top left corner
      canvas!.style.width = `${width}px`;
      canvas!.style.height = `${height}px`;
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      measure();
      redraw();
    }

    function onPointer(event: PointerEvent) {
      if (event.pointerType !== "mouse") return;
      pointerX = event.clientX;
      pointerY = event.clientY;
      pointerOn = true;
    }

    function onPointerOut() {
      pointerOn = false;
      pointerX = -9999;
      pointerY = -9999;
    }

    function onVisibility() {
      if (document.hidden) stop();
      else start();
    }

    function onMotionPreference() {
      stop();
      if (wantsMotion()) start();
      else redraw();
    }

    readPalette();
    html.dataset.liveDots = "on";
    resize();
    start();

    // the theme toggle swaps the dot colour on <html>
    const themeWatcher = new MutationObserver(() => {
      readPalette();
      redraw();
    });
    themeWatcher.observe(html, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });

    window.addEventListener("resize", resize);
    window.addEventListener("scroll", redraw, { passive: true });
    window.addEventListener("pointermove", onPointer, { passive: true });
    document.addEventListener("pointerleave", onPointerOut, { passive: true });
    window.addEventListener("blur", onPointerOut);
    document.addEventListener("visibilitychange", onVisibility);
    lessMotion.addEventListener("change", onMotionPreference);
    hasCursor.addEventListener("change", onMotionPreference);

    return () => {
      stop();
      if (queued) cancelAnimationFrame(queued);
      themeWatcher.disconnect();
      window.removeEventListener("resize", resize);
      window.removeEventListener("scroll", redraw);
      window.removeEventListener("pointermove", onPointer);
      document.removeEventListener("pointerleave", onPointerOut);
      window.removeEventListener("blur", onPointerOut);
      document.removeEventListener("visibilitychange", onVisibility);
      lessMotion.removeEventListener("change", onMotionPreference);
      hasCursor.removeEventListener("change", onMotionPreference);
      delete html.dataset.liveDots;
    };
  }, []);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0"
    />
  );
}
