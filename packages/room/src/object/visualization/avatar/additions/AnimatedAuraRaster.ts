export type AuraColor = [ number, number, number, number ];

export class AnimatedAuraRaster
{
    public readonly width: number;
    public readonly height: number;
    public readonly originX: number;
    public readonly originY: number;
    public readonly data: Uint8ClampedArray;

    constructor(width: number, height: number, originX: number, originY: number)
    {
        this.width = Math.round(width);
        this.height = Math.round(height);
        this.originX = Math.round(originX);
        this.originY = Math.round(originY);
        this.data = new Uint8ClampedArray(this.width * this.height * 4);
    }

    private indexOf(x: number, y: number): number
    {
        const px = (Math.round(x) + this.originX);
        const py = (Math.round(y) + this.originY);

        if((px < 0) || (py < 0) || (px >= this.width) || (py >= this.height)) return -1;

        return (((py * this.width) + px) * 4);
    }

    public set(x: number, y: number, color: AuraColor, alpha: number = 1): void
    {
        const index = this.indexOf(x, y);

        if(index < 0) return;

        this.data[index] = color[0];
        this.data[index + 1] = color[1];
        this.data[index + 2] = color[2];
        this.data[index + 3] = Math.round(color[3] * alpha);
    }

    public blend(x: number, y: number, color: AuraColor, alpha: number = 1): void
    {
        const source = ((color[3] / 255) * Math.max(0, Math.min(1, alpha)));

        if(source <= 0) return;

        const index = this.indexOf(x, y);

        if(index < 0) return;

        const target = (this.data[index + 3] / 255);
        const result = (source + (target * (1 - source)));

        if(result <= 0) return;

        const keep = ((target * (1 - source)) / result);
        const take = (source / result);

        this.data[index] = ((color[0] * take) + (this.data[index] * keep));
        this.data[index + 1] = ((color[1] * take) + (this.data[index + 1] * keep));
        this.data[index + 2] = ((color[2] * take) + (this.data[index + 2] * keep));
        this.data[index + 3] = Math.round(result * 255);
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

    public blendLine(fromX: number, fromY: number, toX: number, toY: number, color: AuraColor, alpha: number = 1): void
    {
        const steps = Math.max(1, Math.ceil(Math.max(Math.abs(toX - fromX), Math.abs(toY - fromY))));
        const visited = new Set<number>();

        for(let i = 0; i <= steps; i++)
        {
            const s = (i / steps);
            const x = Math.round(fromX + ((toX - fromX) * s));
            const y = Math.round(fromY + ((toY - fromY) * s));
            const key = ((y * 4096) + x);

            if(visited.has(key)) continue;

            visited.add(key);
            this.blend(x, y, color, alpha);
        }
    }

    public disc(centerX: number, centerY: number, radius: number, color: AuraColor, alpha: number = 1): void
    {
        const reach = Math.ceil(radius);
        const cx = Math.round(centerX);
        const cy = Math.round(centerY);

        for(let y = -reach; y <= reach; y++)
        {
            for(let x = -reach; x <= reach; x++)
            {
                if(((x * x) + (y * y)) > ((radius * radius) + 0.25)) continue;

                this.blend((cx + x), (cy + y), color, alpha);
            }
        }
    }

    public ring(centerX: number, centerY: number, radius: number, color: AuraColor, alpha: number = 1): void
    {
        const reach = Math.ceil(radius + 1);
        const cx = Math.round(centerX);
        const cy = Math.round(centerY);

        for(let y = -reach; y <= reach; y++)
        {
            for(let x = -reach; x <= reach; x++)
            {
                if(Math.abs(Math.sqrt((x * x) + (y * y)) - radius) > 0.55) continue;

                this.blend((cx + x), (cy + y), color, alpha);
            }
        }
    }

    public rect(x: number, y: number, width: number, height: number, color: AuraColor, alpha: number = 1): void
    {
        const left = Math.round(x);
        const top = Math.round(y);

        for(let row = 0; row < Math.round(height); row++)
        {
            for(let column = 0; column < Math.round(width); column++) this.blend((left + column), (top + row), color, alpha);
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

    public palette(x: number, y: number, rows: string[], colors: Record<string, AuraColor>, outline: AuraColor, alpha: number): void
    {
        const centerX = Math.round(x);
        const centerY = Math.round(y);
        const halfX = Math.floor(rows[0].length / 2);
        const halfY = Math.floor(rows.length / 2);
        const points: [ number, number, AuraColor ][] = [];

        for(let row = 0; row < rows.length; row++)
        {
            for(let column = 0; column < rows[row].length; column++)
            {
                const color = colors[rows[row].charAt(column)];

                if(color) points.push([ (centerX + column - halfX), (centerY + row - halfY), color ]);
            }
        }

        if(outline)
        {
            const filled = new Set(points.map(point => (point[0] + ':' + point[1])));

            for(const point of points)
            {
                for(const offset of [ [ -1, 0 ], [ 1, 0 ], [ 0, -1 ], [ 0, 1 ] ])
                {
                    const nx = (point[0] + offset[0]);
                    const ny = (point[1] + offset[1]);

                    if(!filled.has(nx + ':' + ny)) this.blend(nx, ny, outline, alpha);
                }
            }
        }

        for(const point of points) this.blend(point[0], point[1], point[2], alpha);
    }
}
