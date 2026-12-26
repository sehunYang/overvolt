import {
  autoDetectRenderer,
  Container,
  Geometry,
  Mesh,
  RenderTexture,
  Shader,
  type Renderer,
} from 'pixi.js';
import { LAMP_Y, WORLD_H, WORLD_W, type BoardRect } from './layout';

const MAX_BULBS = 8;

const vertex = `#version 300 es
in vec2 aPosition;
out vec2 vUV;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
uniform vec2 uSize;
void main() {
  vUV = aPosition;
  mat3 m = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix;
  gl_Position = vec4((m * vec3(aPosition * uSize, 1.0)).xy, 0.0, 1.0);
}`;

/** 판 위 조명(style-guide §3.2). 도트마다 4×4 순서 디더로 단계를 나눈다. */
const lightFragment = `#version 300 es
in vec2 vUV;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform vec4 uBoard;                 // x, y, w, h (판 테두리까지)
uniform vec2 uLamp;                  // 천장 조명 x, 세기 0..1
uniform vec4 uBulbs[${MAX_BULBS}];   // x, y, 밝기
uniform vec4 uMeter;                 // 과부하 게이지 x, y, w, h
uniform vec4 uDark;                  // 손전등 x, y, 정전 0..1, 기본 어둠의 밝기
uniform vec2 uWorld;                 // 도트 크기

float bayer(vec2 p) {
  int x = int(mod(p.x, 4.0));
  int y = int(mod(p.y, 4.0));
  int m[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
  return float(m[y * 4 + x]);
}

void main() {
  vec4 c = texture(uTexture, vUV);
  vec2 p = floor(vUV * uWorld);
  float b = bayer(p);
  vec3 rgb = c.rgb;
  float glow = 0.0;
  for (int i = 0; i < ${MAX_BULBS}; i++) {
    float s = uBulbs[i].z;
    if (s <= 0.0) continue;
    float r = (distance(p, uBulbs[i].xy) + (b - 7.5) * 1.2) / sqrt(s);
    glow += (r < 48.0 ? 0.55 : r < 80.0 ? 0.35 : r < 112.0 ? 0.15 : 0.0) * min(1.0, 0.4 + s * 0.6);
  }
  // 정전(spec 2.3b): 손전등 둘레 약 1.2칸과 켜진 전구 둘레만 보인다
  float t0 = distance(p, uDark.xy) + (b - 7.5) * 1.2;
  float torch = t0 < 70.0 ? 1.0 : t0 < 86.0 ? 0.6 : t0 < 100.0 ? 0.28 : 0.0;
  float seen = max(torch, min(1.0, glow * 1.9)) * uDark.z;
  if (p.x >= uBoard.x && p.y >= uBoard.y && p.x < uBoard.x + uBoard.z && p.y < uBoard.y + uBoard.w) {
    vec2 q = vec2((p.x - uLamp.x) / 470.0, (p.y - 330.0) / 330.0);
    float d = dot(q, q) + (b - 7.5) / 16.0 * 0.12;
    float pool = d < 0.30 ? 1.0 : d < 0.55 ? 0.74 : d < 0.85 ? 0.52 : d < 1.2 ? 0.36 : 0.24;
    float k = mix(0.24, pool, uLamp.y);
    // 스스로 빛나는 것(전류 흐르는 도선, 켜진 전구)은 어두운 곳에서도 제 밝기
    bool warm = c.r > 0.784 && c.g > 0.667 && c.b < 0.784;
    bool white = c.r > 0.902 && c.g > 0.902;
    if ((warm || white) && uDark.z < 0.5) k = max(k, 1.0);
    // 정전에는 천장 조명의 최소 밝기(0.24)가 아니라 기본 어둠이 바닥이다.
    k = max(mix(k, uDark.w, uDark.z), seen);
    rgb = c.rgb * k + vec3(1.0, 0.84, 0.47) * glow * 0.55 * (c.rgb + vec3(0.15, 0.15, 0.1));
    float bottom = uBoard.y + uBoard.w - 20.0;
    if (p.y >= ${LAMP_Y}.0 && p.y < bottom) {
      float t = (p.y - ${LAMP_Y}.0) / (bottom - ${LAMP_Y}.0);
      float halfW = 48.0 + 252.0 * pow(t, 0.85);
      float e = 1.0 - abs(p.x - uLamp.x) / halfW;
      if (e > 0.0) {
        float a = 0.16 * pow(1.0 - t, 1.4) * (e < 0.12 ? 0.35 : e < 0.3 ? 0.7 : 1.0);
        if (b / 16.0 <= a / 0.16 * 0.9 + 0.1) rgb += vec3(1.0, 0.93, 0.78) * a * uLamp.y;
      }
    }
  } else {
    // 과부하 게이지는 스스로 빛나는 계기라 정전에도 읽힌다
    bool meter = p.x >= uMeter.x && p.y >= uMeter.y && p.x < uMeter.x + uMeter.z && p.y < uMeter.y + uMeter.w;
    // 화면 바탕색보다 어두워지지는 않는다(빈 곳에 손전등 테두리가 비치지 않게)
    rgb = max(rgb * max(mix(1.0, meter ? 0.7 : uDark.w, uDark.z), seen), min(rgb, vec3(0.055)));
  }
  finalColor = vec4(min(rgb, vec3(1.0)), 1.0);
}`;

/** 도트를 뭉개지 않는 확대: 도트 안은 그대로, 경계 한 픽셀만 섞는다(1.5배 같은 배율에서도 고르게). */
const upscaleFragment = `#version 300 es
in vec2 vUV;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform float uScale;
uniform vec2 uWorld;                 // 도트 크기
void main() {
  vec2 px = vUV * uWorld;
  vec2 seam = floor(px + 0.5);
  vec2 uv = (seam + clamp((px - seam) * uScale, -0.5, 0.5)) / uWorld;
  finalColor = vec4(texture(uTexture, uv).rgb, 1.0);
}`;

function quad(fragment: string, source: RenderTexture, uniforms: Record<string, unknown>) {
  const geometry = new Geometry({
    attributes: { aPosition: [0, 0, 1, 0, 1, 1, 0, 1] },
    indexBuffer: [0, 1, 2, 0, 2, 3],
  });
  const shader = Shader.from({
    gl: { vertex, fragment },
    resources: {
      uTexture: source.source,
      uSampler: source.source.style,
      params: uniforms as never,
    },
  });
  return new Mesh({ geometry, shader });
}

export interface BulbLight {
  x: number;
  y: number;
  /** 밝기 P / P정격 */
  level: number;
}

/**
 * 그리는 순서: 세계(1280×720 도트) → 판 조명 → 빛나는 것 덧그리기 → 화면 크기로 확대.
 * 세계를 도트 해상도로만 그려서 느린 기기에서도 가볍다.
 */
export class Pipeline {
  /** 조명을 받는 것 */
  readonly world = new Container();
  /** 조명 위에 얹는 것(불꽃, 들고 있는 소자, 커서) */
  readonly glow = new Container();
  private readonly raw = RenderTexture.create({ width: WORLD_W, height: WORLD_H });
  private readonly lit = RenderTexture.create({ width: WORLD_W, height: WORLD_H });
  private readonly lightMesh: Mesh<Geometry, Shader>;
  private readonly screenMesh: Mesh<Geometry, Shader>;
  private readonly screen = new Container();
  private readonly light: {
    uSize: Float32Array;
    uWorld: Float32Array;
    uMeter: Float32Array;
    uBoard: Float32Array;
    uLamp: Float32Array;
    uBulbs: Float32Array;
    uDark: Float32Array;
  };
  private readonly out: { uSize: Float32Array; uWorld: Float32Array; uScale: number };
  /** 화면 전체의 폭(도트). PC는 1280 */
  width = WORLD_W;
  /** 가운데 1280도트 양옆에 더 보이는 폭(도트). PC는 0 */
  side = 0;
  /** 세계 좌표 0이 놓이는 화면 도트 x. 해설은 왼쪽 끝에 맞춘다 */
  offset = 0;
  private left = false;
  private board: { r: BoardRect; frame: number } | null = null;

  private constructor(readonly renderer: Renderer) {
    this.raw.source.scaleMode = 'nearest';
    this.lit.source.scaleMode = 'linear';
    const full = () => new Float32Array([WORLD_W, WORLD_H]);
    this.lightMesh = quad(lightFragment, this.raw, {
      uSize: { value: full(), type: 'vec2<f32>' },
      uWorld: { value: full(), type: 'vec2<f32>' },
      uMeter: { value: new Float32Array(4), type: 'vec4<f32>' },
      uBoard: { value: new Float32Array(4), type: 'vec4<f32>' },
      uLamp: { value: new Float32Array([WORLD_W / 2, 1]), type: 'vec2<f32>' },
      uDark: { value: new Float32Array(4), type: 'vec4<f32>' },
      uBulbs: { value: new Float32Array(MAX_BULBS * 4), type: 'vec4<f32>', size: MAX_BULBS },
    });
    this.screenMesh = quad(upscaleFragment, this.lit, {
      uSize: { value: full(), type: 'vec2<f32>' },
      uWorld: { value: full(), type: 'vec2<f32>' },
      uScale: { value: 1, type: 'f32' },
    });
    this.light = this.lightMesh.shader!.resources.params.uniforms;
    this.out = this.screenMesh.shader!.resources.params.uniforms;
    this.screen.addChild(this.screenMesh);
  }

  static async create(canvas: HTMLCanvasElement): Promise<Pipeline> {
    const renderer = await autoDetectRenderer({
      preference: 'webgl',
      canvas,
      width: WORLD_W,
      height: WORLD_H,
      background: 0x0e0e0f,
      antialias: false,
      autoDensity: false,
    });
    return new Pipeline(renderer);
  }

  /** width: 세계의 폭(도트). 세로는 늘 720 */
  resize(pxW: number, pxH: number, width: number): void {
    this.renderer.resize(pxW, pxH);
    this.width = width;
    this.side = (width - WORLD_W) / 2;
    this.raw.resize(width, WORLD_H);
    this.lit.resize(width, WORLD_H);
    this.out.uSize.set([pxW, pxH]);
    this.out.uWorld[0] = this.light.uWorld[0] = this.light.uSize[0] = width;
    this.out.uScale = Math.max(1, pxW / width);
    this.place();
  }

  /** 가운데에 맞출지(플레이) 왼쪽 끝에 맞출지(해설) */
  setAnchor(left: boolean): void {
    this.left = left;
    this.place();
  }

  private place(): void {
    this.offset = this.left ? 0 : this.side;
    this.world.x = this.glow.x = this.offset;
    if (this.board) this.setBoard(this.board.r, this.board.frame);
  }

  setBoard(r: BoardRect, frame: number): void {
    this.board = { r, frame };
    const x = r.x + this.offset;
    this.light.uBoard.set([x - frame, r.y - frame, r.w + 2 * frame, r.h + 2 * frame]);
    this.light.uLamp[0] = x + r.w / 2;
  }

  /** 정전에도 읽히는 과부하 게이지 자리 */
  setMeter(x: number, y: number, w: number, h: number): void {
    this.light.uMeter.set([x + this.offset, y, w, h]);
  }

  /** 천장 조명 세기 0..1 (정전은 0) */
  setLamp(level: number): void {
    this.light.uLamp[1] = level;
  }

  /** 정전 0..1과 손전등 자리 */
  setDark(level: number, x = 0, y = 0, floor = 0.24): void {
    this.light.uDark.set([x + this.offset, y, level, floor]);
  }

  setBulbs(bulbs: readonly BulbLight[]): void {
    this.light.uBulbs.fill(0);
    bulbs.slice(0, MAX_BULBS).forEach((b, i) => {
      this.light.uBulbs.set([b.x + this.offset, b.y, Math.min(b.level, 1.5), 0], i * 4);
    });
  }

  render(): void {
    const r = this.renderer;
    r.render({ container: this.world, target: this.raw, clear: true, clearColor: '#0e0e0f' });
    r.render({ container: this.lightMesh, target: this.lit, clear: true });
    r.render({ container: this.glow, target: this.lit, clear: false });
    r.render({ container: this.screen, clear: true });
  }
}
