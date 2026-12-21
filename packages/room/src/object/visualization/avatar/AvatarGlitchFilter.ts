import { Filter, GlProgram, GpuProgram } from 'pixi.js';

const VERTEX = `in vec2 aPosition;
out vec2 vTextureCoord;

uniform vec4 uInputSize;
uniform vec4 uOutputFrame;
uniform vec4 uOutputTexture;

vec4 filterVertexPosition(void)
{
    vec2 position = aPosition * uOutputFrame.zw + uOutputFrame.xy;

    position.x = position.x * (2.0 / uOutputTexture.x) - 1.0;
    position.y = position.y * (2.0 * uOutputTexture.z / uOutputTexture.y) - uOutputTexture.z;

    return vec4(position, 0.0, 1.0);
}

vec2 filterTextureCoord(void)
{
    return aPosition * (uOutputFrame.zw * uInputSize.zw);
}

void main(void)
{
    gl_Position = filterVertexPosition();
    vTextureCoord = filterTextureCoord();
}
`;

const FRAGMENT = `precision highp float;
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform vec4 uInputSize;
uniform vec4 uInputClamp;
uniform float uTime;
uniform float uSeed;
uniform float uBurst;
uniform float uSplit;

float hash(vec2 value)
{
    vec2 p = fract(value * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);

    return fract(p.x * p.y);
}

void main(void)
{
    vec2 clampMin = uInputClamp.xy;
    vec2 clampMax = uInputClamp.zw;
    vec2 local = (vTextureCoord - clampMin) / max(clampMax - clampMin, vec2(0.0001));
    vec2 pixel = floor(vTextureCoord * uInputSize.xy);
    float stepTime = floor(uTime * 14.0);
    float lower = smoothstep(uSplit - 0.02, uSplit + 0.02, local.y);
    float band = floor(local.y * 28.0);
    float shift = hash(vec2(band, stepTime + uSeed));
    float amount = (shift > 0.72 ? (shift - 0.72) * 3.6 : 0.0) * (lower * 0.6 + uBurst);
    float direction = hash(vec2(band + 7.0, stepTime)) > 0.5 ? 1.0 : -1.0;
    vec2 coord = clamp(vTextureCoord + vec2(direction * amount * 6.0 * uInputSize.z, 0.0), clampMin, clampMax);
    float split = (lower * 1.5 + uBurst * 2.5) * uInputSize.z;
    vec4 base = texture(uTexture, coord);
    float red = texture(uTexture, clamp(coord + vec2(split, 0.0), clampMin, clampMax)).r;
    float blue = texture(uTexture, clamp(coord - vec2(split, 0.0), clampMin, clampMax)).b;
    vec4 color = vec4(red, base.g, blue, base.a);
    float noise = hash(pixel + vec2(stepTime * 1.7, uSeed));
    float staticMix = (lower * 0.55 + uBurst * 0.25) * step(0.001, color.a);

    color.rgb = mix(color.rgb, vec3(noise) * color.a, staticMix);

    float dropout = step(0.86, hash(pixel * 0.5 + vec2(uSeed, stepTime))) * lower;

    color *= 1.0 - dropout * 0.9;

    float scan = mod(pixel.y, 2.0) < 1.0 ? 0.82 : 1.0;

    color.rgb *= mix(1.0, scan, lower);

    finalColor = color;
}
`;

const SOURCE = `struct AuraGlitchUniforms {
  uTime: f32,
  uSeed: f32,
  uBurst: f32,
  uSplit: f32,
};

struct GlobalFilterUniforms {
  uInputSize: vec4<f32>,
  uInputPixel: vec4<f32>,
  uInputClamp: vec4<f32>,
  uOutputFrame: vec4<f32>,
  uGlobalFrame: vec4<f32>,
  uOutputTexture: vec4<f32>,
};

@group(0) @binding(0) var<uniform> gfu: GlobalFilterUniforms;
@group(0) @binding(1) var uTexture: texture_2d<f32>;
@group(0) @binding(2) var uSampler: sampler;
@group(1) @binding(0) var<uniform> auraGlitchUniforms: AuraGlitchUniforms;

struct VSOutput {
  @builtin(position) position: vec4<f32>,
  @location(0) uv: vec2<f32>
};

fn filterVertexPosition(aPosition: vec2<f32>) -> vec4<f32>
{
  var position = aPosition * gfu.uOutputFrame.zw + gfu.uOutputFrame.xy;

  position.x = position.x * (2.0 / gfu.uOutputTexture.x) - 1.0;
  position.y = position.y * (2.0 * gfu.uOutputTexture.z / gfu.uOutputTexture.y) - gfu.uOutputTexture.z;

  return vec4(position, 0.0, 1.0);
}

fn filterTextureCoord(aPosition: vec2<f32>) -> vec2<f32>
{
  return aPosition * (gfu.uOutputFrame.zw * gfu.uInputSize.zw);
}

@vertex
fn mainVertex(@location(0) aPosition: vec2<f32>) -> VSOutput
{
  return VSOutput(filterVertexPosition(aPosition), filterTextureCoord(aPosition));
}

fn hash(value: vec2<f32>) -> f32
{
  var p = fract(value * vec2<f32>(123.34, 456.21));
  p = p + dot(p, p + 45.32);

  return fract(p.x * p.y);
}

@fragment
fn mainFragment(@builtin(position) position: vec4<f32>, @location(0) uv: vec2<f32>) -> @location(0) vec4<f32>
{
  let u = auraGlitchUniforms;
  let clampMin = gfu.uInputClamp.xy;
  let clampMax = gfu.uInputClamp.zw;
  let local = (uv - clampMin) / max(clampMax - clampMin, vec2<f32>(0.0001));
  let pixel = floor(uv * gfu.uInputSize.xy);
  let stepTime = floor(u.uTime * 14.0);
  let lower = smoothstep(u.uSplit - 0.02, u.uSplit + 0.02, local.y);
  let band = floor(local.y * 28.0);
  let shift = hash(vec2<f32>(band, stepTime + u.uSeed));
  let amount = select(0.0, (shift - 0.72) * 3.6, shift > 0.72) * (lower * 0.6 + u.uBurst);
  let direction = select(-1.0, 1.0, hash(vec2<f32>(band + 7.0, stepTime)) > 0.5);
  let coord = clamp(uv + vec2<f32>(direction * amount * 6.0 * gfu.uInputSize.z, 0.0), clampMin, clampMax);
  let split = (lower * 1.5 + u.uBurst * 2.5) * gfu.uInputSize.z;
  let base = textureSample(uTexture, uSampler, coord);
  let red = textureSample(uTexture, uSampler, clamp(coord + vec2<f32>(split, 0.0), clampMin, clampMax)).r;
  let blue = textureSample(uTexture, uSampler, clamp(coord - vec2<f32>(split, 0.0), clampMin, clampMax)).b;
  var color = vec4<f32>(red, base.g, blue, base.a);
  let noise = hash(pixel + vec2<f32>(stepTime * 1.7, u.uSeed));
  let staticMix = (lower * 0.55 + u.uBurst * 0.25) * step(0.001, color.a);

  color = vec4<f32>(mix(color.rgb, vec3<f32>(noise) * color.a, staticMix), color.a);

  let dropout = step(0.86, hash(pixel * 0.5 + vec2<f32>(u.uSeed, stepTime))) * lower;

  color = color * (1.0 - dropout * 0.9);

  let scan = select(1.0, 0.82, (pixel.y % 2.0) < 1.0);

  return vec4<f32>(color.rgb * mix(1.0, scan, lower), color.a);
}
`;

export class AvatarGlitchFilter extends Filter
{
    private static BURST_EVERY: number = 2.4;
    private static BURST_LENGTH: number = 0.32;
    private static STEP: number = (1 / 14);

    private _step: number;

    constructor(seed: number)
    {
        const glProgram = GlProgram.from({ vertex: VERTEX, fragment: FRAGMENT, name: 'avatar-glitch-filter' });
        const gpuProgram = GpuProgram.from({ vertex: { source: SOURCE, entryPoint: 'mainVertex' }, fragment: { source: SOURCE, entryPoint: 'mainFragment' } });

        super({
            glProgram,
            gpuProgram,
            resources: {
                auraGlitchUniforms: {
                    uTime: { value: 0, type: 'f32' },
                    uSeed: { value: (seed % 97), type: 'f32' },
                    uBurst: { value: 0, type: 'f32' },
                    uSplit: { value: 0.5, type: 'f32' }
                }
            }
        });

        this._step = -1;
    }

    public tick(milliseconds: number): boolean
    {
        const time = (milliseconds / 1000);
        const step = Math.floor(time / AvatarGlitchFilter.STEP);

        if(step === this._step) return false;

        this._step = step;

        const uniforms = this.resources.auraGlitchUniforms.uniforms;
        const seed = uniforms.uSeed;
        const cycle = (((time + (seed * 0.37)) % AvatarGlitchFilter.BURST_EVERY) / AvatarGlitchFilter.BURST_EVERY);
        const burstEnd = (AvatarGlitchFilter.BURST_LENGTH / AvatarGlitchFilter.BURST_EVERY);

        uniforms.uTime = (time % 1000);
        uniforms.uBurst = ((cycle < burstEnd) ? (1 - ((cycle / burstEnd) * 0.5)) : 0);
        uniforms.uSplit = (0.5 + (0.08 * Math.sin((time + seed) * 1.3)));

        return true;
    }
}
