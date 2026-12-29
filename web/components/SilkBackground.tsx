"use client";

import { useEffect, useRef } from "react";
import { SILK_FRAGMENT } from "@/lib/silk.frag";

const VERTEX = "attribute vec2 a; void main() { gl_Position = vec4(a, 0.0, 1.0); }";
// #001219, #005F73, #94D2BD, #E9D8A6 (the shader has eight colour slots, four are used)
const COLORS = new Float32Array(24);
COLORS.set([0, 0.071, 0.098, 0, 0.373, 0.451, 0.58, 0.824, 0.741, 0.914, 0.847, 0.651]);

function setup(gl: WebGLRenderingContext) {
  const program = gl.createProgram()!;
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, SILK_FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn("Silk background unavailable:", gl.getProgramInfoLog(program));
    return null;
  }
  gl.useProgram(program);

  // One triangle that covers the whole screen
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, "a");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

  const at = (name: string) => gl.getUniformLocation(program, name);
  gl.uniform3fv(at("u_colors[0]"), COLORS);
  gl.uniform4f(at("u_shape"), 1.56, 0.36, 0.51, 0.02);
  gl.uniform4f(at("u_surface"), 2.18, 1.09, 0, 1);
  gl.uniform4f(at("u_finish"), 0, 0, 0, 0.04);
  gl.uniform4f(at("u_transform"), 2523, 2.71, 0.2, 0);
  return { scene: at("u_scene"), space: at("u_space"), cursor: at("u_cursor") };
}

export default function SilkBackground() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const gl = canvas?.getContext("webgl", { antialias: false });
    if (!canvas || !gl) return; // the CSS background colour stays
    let uniforms = setup(gl);

    const still = matchMedia("(prefers-reduced-motion: reduce)");
    const pointer = { x: 0, y: 0, targetX: 0, targetY: 0, presence: 0, target: 0 };
    let frame = 0;
    let seconds = 0;
    let last = 0;

    function draw() {
      if (!uniforms || !canvas || !gl) return;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.round(canvas.clientWidth * ratio);
      const height = Math.round(canvas.clientHeight * ratio);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
        gl.viewport(0, 0, width, height);
      }
      gl.uniform4f(uniforms.scene, width, height, seconds * -1.24, 4);
      gl.uniform4f(uniforms.space, -0.21, 0.24, pointer.x, pointer.y);
      gl.uniform4f(uniforms.cursor, pointer.presence, 2, 0.6, 0.63);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    function tick(now: number) {
      const delta = last ? Math.min((now - last) / 1000, 0.1) : 0;
      last = now;
      seconds += delta;
      const ease = 1 - Math.exp(-delta * 8);
      pointer.x += (pointer.targetX - pointer.x) * ease;
      pointer.y += (pointer.targetY - pointer.y) * ease;
      pointer.presence += (pointer.target - pointer.presence) * ease;
      draw();
      frame = requestAnimationFrame(tick);
    }

    // Animate only while visible; reduced motion gets a single still frame
    function restart() {
      cancelAnimationFrame(frame);
      last = 0;
      if (still.matches) draw();
      else if (!document.hidden) frame = requestAnimationFrame(tick);
    }

    // The canvas sits behind the content, so listen on the window
    function move(event: PointerEvent) {
      const box = canvas!.getBoundingClientRect();
      pointer.targetX = ((event.clientX - box.left) / box.width) * 2 - 1;
      pointer.targetY = 1 - ((event.clientY - box.top) / box.height) * 2;
      pointer.target = 1;
    }
    const leave = () => (pointer.target = 0);
    const resize = () => still.matches && draw();
    const lost = (event: Event) => {
      event.preventDefault();
      uniforms = null;
    };
    const restored = () => {
      uniforms = setup(gl);
      restart();
    };

    window.addEventListener("pointermove", move);
    document.documentElement.addEventListener("pointerleave", leave);
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", restart);
    still.addEventListener("change", restart);
    canvas.addEventListener("webglcontextlost", lost);
    canvas.addEventListener("webglcontextrestored", restored);
    restart();

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("pointerleave", leave);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", restart);
      still.removeEventListener("change", restart);
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", restored);
    };
  }, []);

  return <canvas ref={ref} className="silk" aria-hidden />;
}
