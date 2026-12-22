import { defaultFilterVert, Filter, GlProgram } from 'pixi.js';

const fragment = `
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform vec4 uInputPixel;
uniform vec4 uInputClamp;
uniform vec2 uDirection;
uniform vec3 uKernel;

vec4 pixelAt(float offset)
{
    return texture(uTexture, clamp(vTextureCoord + (uDirection * uInputPixel.zw * offset), uInputClamp.xy, uInputClamp.zw));
}

void main(void)
{
    vec4 total = pixelAt(0.0);

    // GLSL ES 1.0 loops need a constant bound; 127 covers the widest box of 255 px.
    for(float i = 1.0; i <= 127.0; i += 1.0)
    {
        if(i > uKernel.x) break;

        total += pixelAt(i) + pixelAt(-i);
    }

    total += (pixelAt(uKernel.x + 1.0) + pixelAt(-uKernel.x - 1.0)) * uKernel.y;

    // Flash works in 8 bit fixed point and rounds every pass down.
    finalColor = floor((total / uKernel.z) * 255.0) / 255.0;
}
`;

/**
 * One axis of one pass of the Flash BlurFilter: a box `size` px wide. When the size is not a whole odd number, the
 * two end pixels get the fractional weight.
 */
export class BoxBlurFilter extends Filter
{
    private _kernel: Float32Array;

    constructor(horizontal: boolean)
    {
        super({
            gpuProgram: null,
            glProgram: GlProgram.from({ vertex: defaultFilterVert, fragment, name: 'box-blur-filter', preferredFragmentPrecision: 'highp' }),
            resources: {
                boxBlurUniforms: {
                    uDirection: { value: new Float32Array([ horizontal ? 1 : 0, horizontal ? 0 : 1 ]), type: 'vec2<f32>' },
                    uKernel: { value: new Float32Array(3), type: 'vec3<f32>' }
                }
            }
        });

        this._kernel = this.resources.boxBlurUniforms.uniforms.uKernel;
        this.size = 0;
    }

    public set size(value: number)
    {
        const size = Math.min(255, value);

        this.enabled = (size > 1);

        if(!this.enabled) return;

        const radius = (size - 1) / 2;
        const middle = Math.ceil(radius) - 1;

        this._kernel[0] = middle;
        this._kernel[1] = Math.floor((radius - middle) * 255) / 255;
        this._kernel[2] = size;
    }
}
