import { Rectangle, Texture } from 'pixi.js';

type AuraColor = [ number, number, number, number ];

interface IAuraRibbon
{
    height: number;
    radiusX: number;
    phase: number;
    span: number;
}

interface IAuraFlake
{
    angle: number;
    height: number;
    radiusX: number;
    size: number;
}

export interface IAnimatedAuraFrameSet
{
    textures: Texture[];
    offsetX: number;
    offsetY: number;
}

class AnimatedAuraRaster
{
    public readonly width: number;
    public readonly height: number;
    public readonly originX: number;
    public readonly originY: number;
    public readonly data: Uint8ClampedArray;

    constructor(width: number, height: number, originX: number, originY: number)
    {
        this.width = width;
        this.height = height;
        this.originX = originX;
        this.originY = originY;
        this.data = new Uint8ClampedArray(width * height * 4);
    }

    public set(x: number, y: number, color: AuraColor, alpha: number = 1): void
    {
        const px = (Math.round(x) + this.originX);
        const py = (Math.round(y) + this.originY);

        if((px < 0) || (py < 0) || (px >= this.width) || (py >= this.height)) return;

        const index = (((py * this.width) + px) * 4);

        this.data[index] = color[0];
        this.data[index + 1] = color[1];
        this.data[index + 2] = color[2];
        this.data[index + 3] = Math.round(color[3] * alpha);
    }

    public fillEllipse(radiusX: number, radiusY: number, fill: AuraColor, rim: AuraColor): void
    {
        const inside = (x: number, y: number) => ((((x * x) / (radiusX * radiusX)) + ((y * y) / (radiusY * radiusY))) <= 1);

        for(let y = -Math.ceil(radiusY); y <= Math.ceil(radiusY); y++)
        {
            for(let x = -Math.ceil(radiusX); x <= Math.ceil(radiusX); x++)
            {
                if(!inside(x, y)) continue;

                const edge = (!inside((x - 1), y) || !inside((x + 1), y) || !inside(x, (y - 1)) || !inside(x, (y + 1)));

                this.set(x, y, (edge ? rim : fill));
            }
        }
    }

    public line(fromX: number, fromY: number, toX: number, toY: number, color: AuraColor, alpha: number = 1): void
    {
        const steps = Math.max(1, Math.ceil(Math.max(Math.abs(toX - fromX), Math.abs(toY - fromY)) * 2));

        for(let i = 0; i <= steps; i++)
        {
            const s = (i / steps);

            this.set((fromX + ((toX - fromX) * s)), (fromY + ((toY - fromY) * s)), color, alpha);
        }
    }

    public pattern(x: number, y: number, rows: string[], color: AuraColor, outline: AuraColor, alpha: number): void
    {
        const centerX = Math.round(x);
        const centerY = Math.round(y);
        const halfX = Math.floor(rows[0].length / 2);
        const halfY = Math.floor(rows.length / 2);
        const points: number[][] = [];

        for(let row = 0; row < rows.length; row++)
        {
            for(let column = 0; column < rows[row].length; column++)
            {
                if(rows[row].charAt(column) === '#') points.push([ (centerX + column - halfX), (centerY + row - halfY) ]);
            }
        }

        const filled = new Set(points.map(point => (point[0] + ':' + point[1])));

        for(const point of points)
        {
            for(const offset of [ [ -1, 0 ], [ 1, 0 ], [ 0, -1 ], [ 0, 1 ] ])
            {
                const nx = (point[0] + offset[0]);
                const ny = (point[1] + offset[1]);

                if(!filled.has(nx + ':' + ny)) this.set(nx, ny, outline, alpha);
            }
        }

        for(const point of points) this.set(point[0], point[1], color, alpha);
    }
}

export class AnimatedAuraFrames
{
    public static WAVE: string = 'wave';
    public static SNOW: string = 'snow';
    public static LAYER_FLOOR: number = 0;
    public static LAYER_BACK: number = 1;
    public static LAYER_FRONT: number = 2;
    public static FRAME_COUNT: number = 32;
    public static FRAME_TIME: number = 90;

    private static COLUMNS: number = 8;
    private static CACHE: Map<string, IAnimatedAuraFrameSet> = new Map();

    private static WAVE_FILL: AuraColor = [ 45, 127, 211, 200 ];
    private static WAVE_RIM: AuraColor = [ 24, 92, 170, 235 ];
    private static WAVE_FRONT: AuraColor = [ 74, 166, 242, 235 ];
    private static WAVE_BACK: AuraColor = [ 52, 128, 210, 215 ];
    private static WAVE_EDGE: AuraColor = [ 30, 98, 180, 235 ];
    private static WAVE_BACK_CREST: AuraColor = [ 220, 238, 255, 230 ];
    private static SNOW_FILL: AuraColor = [ 104, 176, 232, 200 ];
    private static SNOW_RIM: AuraColor = [ 62, 136, 206, 235 ];
    private static SNOW_OUTLINE: AuraColor = [ 70, 140, 210, 170 ];
    private static WHITE: AuraColor = [ 255, 255, 255, 255 ];
    private static LINE: AuraColor = [ 255, 255, 255, 230 ];

    private static FLAKE_LARGE: string[] = [ '...#...', '.#.#.#.', '..###..', '#######', '..###..', '.#.#.#.', '...#...' ];
    private static FLAKE_MEDIUM: string[] = [ '#.#.#', '.###.', '#####', '.###.', '#.#.#' ];
    private static FLAKE_SMALL: string[] = [ '.#.', '###', '.#.' ];
    private static FLAKE_DOT: string[] = [ '#' ];

    public static isAnimatedAura(value: string): boolean
    {
        return ((value === AnimatedAuraFrames.WAVE) || (value === AnimatedAuraFrames.SNOW));
    }

    public static getFrames(type: string, layer: number, small: boolean): IAnimatedAuraFrameSet
    {
        if(!AnimatedAuraFrames.isAnimatedAura(type)) return null;

        const key = (type + '_' + layer + '_' + (small ? 's' : 'l'));

        let frames = AnimatedAuraFrames.CACHE.get(key);

        if(!frames)
        {
            frames = AnimatedAuraFrames.createFrames(type, layer, (small ? 0.5 : 1));

            if(frames) AnimatedAuraFrames.CACHE.set(key, frames);
        }

        return frames;
    }

    private static createRaster(layer: number, scale: number): AnimatedAuraRaster
    {
        if(layer === AnimatedAuraFrames.LAYER_FLOOR) return new AnimatedAuraRaster((64 * scale), (36 * scale), (32 * scale), (18 * scale));

        return new AnimatedAuraRaster((64 * scale), (100 * scale), (32 * scale), (90 * scale));
    }

    private static createFrames(type: string, layer: number, scale: number): IAnimatedAuraFrameSet
    {
        const sample = AnimatedAuraFrames.createRaster(layer, scale);
        const rows = Math.ceil(AnimatedAuraFrames.FRAME_COUNT / AnimatedAuraFrames.COLUMNS);
        const canvas = document.createElement('canvas');

        canvas.width = (sample.width * AnimatedAuraFrames.COLUMNS);
        canvas.height = (sample.height * rows);

        const context = canvas.getContext('2d');

        if(!context) return null;

        for(let frame = 0; frame < AnimatedAuraFrames.FRAME_COUNT; frame++)
        {
            const raster = AnimatedAuraFrames.createRaster(layer, scale);
            const time = (frame / AnimatedAuraFrames.FRAME_COUNT);

            if(type === AnimatedAuraFrames.WAVE) AnimatedAuraFrames.drawWave(raster, layer, scale, time);
            else AnimatedAuraFrames.drawSnow(raster, layer, scale, time);

            const image = context.createImageData(raster.width, raster.height);

            image.data.set(raster.data);

            context.putImageData(image, ((frame % AnimatedAuraFrames.COLUMNS) * raster.width), (Math.floor(frame / AnimatedAuraFrames.COLUMNS) * raster.height));
        }

        const source = Texture.from(canvas, true).source;
        const textures: Texture[] = [];

        source.scaleMode = 'nearest';

        for(let frame = 0; frame < AnimatedAuraFrames.FRAME_COUNT; frame++)
        {
            textures.push(new Texture({ source, frame: new Rectangle(((frame % AnimatedAuraFrames.COLUMNS) * sample.width), (Math.floor(frame / AnimatedAuraFrames.COLUMNS) * sample.height), sample.width, sample.height) }));
        }

        return { textures, offsetX: -sample.originX, offsetY: -sample.originY };
    }

    private static drawWave(raster: AnimatedAuraRaster, layer: number, scale: number, time: number): void
    {
        if(layer === AnimatedAuraFrames.LAYER_FLOOR)
        {
            const radiusX = (30 * scale);
            const radiusY = (15 * scale);
            const period = (12 * scale);
            const length = (7 * scale);
            const crest = ((scale < 1) ? 1 : 1.6);
            const shift = (time * period * 2);
            const lines = [ -9, -4, 1, 6, 11 ];

            raster.fillEllipse(radiusX, radiusY, AnimatedAuraFrames.WAVE_FILL, AnimatedAuraFrames.WAVE_RIM);

            lines.forEach((line, index) =>
            {
                const y = Math.round(line * scale);
                const ratio = (y / radiusY);

                if(Math.abs(ratio) >= 1) return;

                const half = ((radiusX * Math.sqrt(1 - (ratio * ratio))) - (3 * scale));
                const direction = ((index % 2) ? -1 : 1);
                const start = (index * 5 * scale);

                for(let x = -Math.floor(half); x <= Math.floor(half); x++)
                {
                    const position = ((((x + start + (direction * shift)) % period) + period) % period);

                    if(position >= length) continue;

                    const lift = Math.round(crest * Math.sin((Math.PI * position) / (length - 1)));

                    raster.set(x, (y - lift), AnimatedAuraFrames.LINE);
                }
            });

            return;
        }

        const ribbons: IAuraRibbon[] = [
            { height: (12 * scale), radiusX: (24 * scale), phase: 0, span: (Math.PI * 1.25) },
            { height: (38 * scale), radiusX: (22 * scale), phase: Math.PI, span: (Math.PI * 1.25) }
        ];

        for(const ribbon of ribbons)
        {
            const radiusY = (ribbon.radiusX / 2);
            const bob = (2 * scale * Math.sin((Math.PI * 4 * time) + ribbon.phase));
            const start = ((Math.PI * 2 * time) + ribbon.phase);
            const samples = Math.ceil(ribbon.span * ribbon.radiusX * 2);

            for(let i = 0; i <= samples; i++)
            {
                const s = (i / samples);
                const angle = (start + (s * ribbon.span));
                const front = (Math.sin(angle) >= 0);

                if(front !== (layer === AnimatedAuraFrames.LAYER_FRONT)) continue;

                const x = (ribbon.radiusX * Math.cos(angle));
                const y = ((-ribbon.height + bob) + (radiusY * Math.sin(angle)));
                const thickness = Math.max(1, Math.round((1 + (2.4 * Math.sin(Math.PI * s))) * scale));
                const foam = (s > 0.85);

                for(let j = 0; j < thickness; j++)
                {
                    let color = (front ? AnimatedAuraFrames.WAVE_FRONT : AnimatedAuraFrames.WAVE_BACK);

                    if((j === (thickness - 1)) || (foam && (j >= (thickness - 2)))) color = (front ? AnimatedAuraFrames.WHITE : AnimatedAuraFrames.WAVE_BACK_CREST);
                    else if((j === 0) && (thickness >= 3) && front) color = AnimatedAuraFrames.WAVE_EDGE;

                    raster.set(x, (y - j), color);
                }
            }
        }
    }

    private static drawSnow(raster: AnimatedAuraRaster, layer: number, scale: number, time: number): void
    {
        if(layer === AnimatedAuraFrames.LAYER_FLOOR)
        {
            const radiusX = (30 * scale);
            const radiusY = (15 * scale);
            const arm = (radiusX - (5 * scale));
            const rotation = ((Math.PI / 3) * time);

            raster.fillEllipse(radiusX, radiusY, AnimatedAuraFrames.SNOW_FILL, AnimatedAuraFrames.SNOW_RIM);

            const point = (angle: number, distance: number) => [ (Math.cos(angle) * distance), ((Math.sin(angle) * distance) / 2) ];

            for(let i = 0; i < 6; i++)
            {
                const angle = (rotation + ((Math.PI / 3) * i));
                const end = point(angle, arm);

                raster.line(0, 0, end[0], end[1], AnimatedAuraFrames.LINE);

                for(const position of [ 0.5, 0.78 ])
                {
                    const base = point(angle, (arm * position));
                    const branch = (arm * ((position < 0.6) ? 0.26 : 0.18));

                    for(const side of [ -1, 1 ])
                    {
                        const tip = point((angle + (side * (Math.PI / 4))), branch);

                        raster.line(base[0], base[1], (base[0] + tip[0]), (base[1] + tip[1]), AnimatedAuraFrames.LINE);
                    }
                }
            }

            return;
        }

        const total = 14;
        const flakes: IAuraFlake[] = [];

        for(let i = 0; i < total; i++)
        {
            const fall = (((((i / total) - time) % 1) + 1) % 1);

            flakes.push({
                angle: (Math.PI * 2 * (((i * 0.618034) % 1) + time)),
                height: fall,
                radiusX: ((22 + ((i % 3) * 2.5)) * scale),
                size: Math.min(2, (i % 4))
            });
        }

        for(const flake of flakes)
        {
            const front = (Math.sin(flake.angle) >= 0);

            if(front !== (layer === AnimatedAuraFrames.LAYER_FRONT)) continue;

            const fade = Math.max(0, Math.min(1, (flake.height / 0.15), ((1 - flake.height) / 0.15)));

            if(fade <= 0) continue;

            const x = (flake.radiusX * Math.cos(flake.angle));
            const y = ((-(2 + (70 * flake.height)) * scale) + ((flake.radiusX / 2) * Math.sin(flake.angle)));
            let rows = AnimatedAuraFrames.FLAKE_SMALL;

            if(scale < 1) rows = ((flake.size === 2) ? AnimatedAuraFrames.FLAKE_DOT : AnimatedAuraFrames.FLAKE_SMALL);
            else if(flake.size === 0) rows = AnimatedAuraFrames.FLAKE_LARGE;
            else if(flake.size === 1) rows = AnimatedAuraFrames.FLAKE_MEDIUM;

            raster.pattern(x, y, rows, AnimatedAuraFrames.WHITE, AnimatedAuraFrames.SNOW_OUTLINE, (fade * (front ? 1 : 0.8)));
        }
    }
}
