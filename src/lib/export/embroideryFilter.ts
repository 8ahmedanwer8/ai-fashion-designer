/**
 * The "stitched" look for embroidered elements, as one SVG <filter> shared by
 * the canvas (CSS `filter: url(#...)`) and exports (`filter="url(#...)"`), so
 * an exported PNG looks exactly like the canvas.
 *
 *   1. Satin threads: fine directional noise modulates brightness, like light
 *      catching parallel stitches.
 *   2. Raised edge: specular lighting on the blurred shape gives the padded,
 *      slightly domed look of fill stitches.
 *   3. Thickness: a small offset shadow under the thread.
 */
export function embroideryFilterMarkup(id: string): string {
  return (
    `<filter id="${id}" x="-6%" y="-6%" width="112%" height="112%" color-interpolation-filters="sRGB">` +
    // 1. satin texture
    `<feTurbulence type="fractalNoise" baseFrequency="0.045 0.9" numOctaves="2" seed="7" result="noise"/>` +
    `<feColorMatrix in="noise" type="matrix" values="0.33 0.33 0.33 0 0  0.33 0.33 0.33 0 0  0.33 0.33 0.33 0 0  0 0 0 0 1" result="grain"/>` +
    `<feComposite in="SourceGraphic" in2="grain" operator="arithmetic" k1="0.9" k2="0.55" k3="0" k4="0" result="textured"/>` +
    `<feComposite in="textured" in2="SourceAlpha" operator="in" result="threads"/>` +
    // 2. raised edge
    `<feGaussianBlur in="SourceAlpha" stdDeviation="1.4" result="dome"/>` +
    `<feSpecularLighting in="dome" surfaceScale="2.5" specularConstant="0.45" specularExponent="20" lighting-color="#ffffff" result="spec">` +
    `<feDistantLight azimuth="225" elevation="48"/>` +
    `</feSpecularLighting>` +
    `<feComposite in="spec" in2="SourceAlpha" operator="in" result="sheen"/>` +
    // A light sheen only: a strong one washes every thread color out.
    `<feComposite in="threads" in2="sheen" operator="arithmetic" k1="0" k2="1" k3="0.25" k4="0" result="lit"/>` +
    // 3. thickness shadow
    `<feGaussianBlur in="SourceAlpha" stdDeviation="0.9" result="sblur"/>` +
    `<feOffset in="sblur" dx="0.8" dy="1.3" result="soff"/>` +
    `<feColorMatrix in="soff" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.55 0" result="shadow"/>` +
    `<feMerge><feMergeNode in="shadow"/><feMergeNode in="lit"/></feMerge>` +
    `</filter>`
  );
}

/** Filter id used by the on-screen canvas. */
export const CANVAS_EMBROIDERY_FILTER = "tc-embroidery";
