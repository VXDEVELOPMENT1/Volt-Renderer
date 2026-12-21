import { AnimatedAuraRaster, AuraColor } from './AnimatedAuraRaster';

export type AnimatedAuraPainter = (raster: AnimatedAuraRaster, front: boolean, scale: number, time: number, frame: number) => void;

const TAU = (Math.PI * 2);

const fract = (value: number) => (value - Math.floor(value));

const random = (seed: number): number =>
{
    let value = ((seed + 0x6D2B79F5) | 0);

    value = Math.imul((value ^ (value >>> 15)), (value | 1));
    value ^= (value + Math.imul((value ^ (value >>> 7)), (value | 61)));

    return (((value ^ (value >>> 14)) >>> 0) / 4294967296);
};

const fade = (progress: number, fadeIn: number, fadeOut: number) => Math.max(0, Math.min(1, (progress / fadeIn), ((1 - progress) / fadeOut)));

const isFront = (angle: number) => (Math.sin(angle) >= 0);

const shade = (color: AuraColor, amount: number): AuraColor => [ (color[0] * amount), (color[1] * amount), (color[2] * amount), color[3] ];

const WHITE: AuraColor = [ 255, 255, 255, 255 ];
const PLUS: string[] = [ '.#.', '###', '.#.' ];

const twinkle = (raster: AnimatedAuraRaster, x: number, y: number, color: AuraColor, scale: number, alpha: number) =>
{
    raster.blend(x, y, WHITE, alpha);

    if(scale < 1) return;

    raster.blend((x - 1), y, color, (alpha * 0.7));
    raster.blend((x + 1), y, color, (alpha * 0.7));
    raster.blend(x, (y - 1), color, (alpha * 0.7));
    raster.blend(x, (y + 1), color, (alpha * 0.7));
};

const FIRE_CORE: AuraColor = [ 255, 246, 196, 255 ];
const FIRE_YELLOW: AuraColor = [ 255, 206, 64, 255 ];
const FIRE_ORANGE: AuraColor = [ 255, 128, 24, 255 ];
const FIRE_RED: AuraColor = [ 214, 48, 14, 255 ];
const FIRE_DARK: AuraColor = [ 150, 24, 8, 255 ];
const EMBER_HOT: AuraColor = [ 255, 236, 140, 255 ];

const paintFlame = (raster: AnimatedAuraRaster, baseX: number, baseY: number, width: number, height: number, scale: number, time: number, phase: number, opacity: number) =>
{
    const rows = Math.max(2, Math.round(height));

    for(let row = 0; row < rows; row++)
    {
        const rel = (row / rows);
        const half = (width * Math.pow((1 - rel), 0.75) * ((rel < 0.12) ? (0.65 + (rel * 2.9)) : 1));
        const sway = (2.2 * scale * rel * Math.sin((TAU * ((3 * time) + phase)) + ((row * 0.22) / scale)));
        const center = (baseX + sway);
        const reach = Math.ceil(half);

        for(let column = -reach; column <= reach; column++)
        {
            const distance = (Math.abs(column) / Math.max(half, 0.5));

            if(distance > 1) continue;

            const heat = ((1 - rel) * (1 - (distance * 0.75)));
            const color = ((heat > 0.7) ? FIRE_CORE : (heat > 0.48) ? FIRE_YELLOW : (heat > 0.26) ? FIRE_ORANGE : (heat > 0.1) ? FIRE_RED : FIRE_DARK);
            const edge = ((distance > 0.8) ? 0.75 : 1);
            const top = ((rel > 0.78) ? ((1 - rel) / 0.22) : 1);

            raster.blend((center + column), (baseY - row), color, (opacity * edge * top));
        }
    }
};

export const paintFire: AnimatedAuraPainter = (raster, front, scale, time) =>
{
    const tongues = 16;
    const radiusX = (17 * scale);

    for(let i = 0; i < tongues; i++)
    {
        const angle = (((TAU * i) / tongues) + 0.22);

        if(isFront(angle) !== front) continue;

        const seed = (i * 97);
        const side = Math.abs(Math.cos(angle));
        const flicker = (0.72 + (0.2 * Math.sin(TAU * ((2 * time) + random(seed)))) + (0.12 * Math.sin(TAU * ((5 * time) + random(seed + 1)))));
        const height = ((front ? 28 : 56) * scale * (0.75 + (0.45 * side)) * flicker);
        const width = ((front ? 3.2 : 4.4) * scale * (0.8 + (0.3 * random(seed + 2))));
        const baseX = (radiusX * Math.cos(angle));
        const baseY = ((-1 * scale) + ((radiusX / 2) * Math.sin(angle)));

        paintFlame(raster, baseX, baseY, width, height, scale, time, random(seed + 3), (front ? 0.88 : 1));
    }

    const embers = 22;

    for(let i = 0; i < embers; i++)
    {
        const seed = (500 + (i * 31));
        const angle = (TAU * random(seed));

        if(isFront(angle) !== front) continue;

        const progress = fract(random(seed + 1) + (time * (1 + (i % 2))));
        const radius = ((12 + (12 * random(seed + 2))) * scale);
        const x = ((radius * Math.cos(angle)) + (3 * scale * Math.sin(TAU * ((2 * time) + random(seed + 3)))));
        const y = ((-(6 + (96 * progress)) * scale) + ((radius / 2) * Math.sin(angle)));
        const color = ((progress < 0.35) ? EMBER_HOT : (progress < 0.7) ? FIRE_ORANGE : FIRE_RED);
        const alpha = Math.max(0, (1 - (progress * progress)));

        raster.blend(x, y, color, alpha);

        if((scale >= 1) && ((i % 3) === 0)) raster.blend(x, (y + 1), color, (alpha * 0.5));
    }
};

const CONFETTI_COLORS: AuraColor[] = [
    [ 255, 72, 96, 255 ],
    [ 255, 204, 48, 255 ],
    [ 64, 206, 118, 255 ],
    [ 74, 152, 255, 255 ],
    [ 255, 122, 204, 255 ],
    [ 176, 104, 255, 255 ],
    [ 255, 152, 56, 255 ],
    [ 255, 255, 255, 255 ]
];

const paintPiece = (raster: AnimatedAuraRaster, x: number, y: number, tumble: number, color: AuraColor, scale: number, alpha: number) =>
{
    const dark = shade(color, 0.72);

    if(scale < 1)
    {
        raster.blend(x, y, ((tumble === 2) ? dark : color), alpha);

        if(tumble === 0) raster.blend((x + 1), y, dark, alpha);

        return;
    }

    if(tumble === 0)
    {
        raster.rect((x - 2), (y - 1), 4, 2, color, alpha);
        raster.rect((x - 2), (y + 1), 4, 1, dark, alpha);

        return;
    }

    if(tumble === 2)
    {
        raster.rect(x, (y - 2), 1, 4, dark, alpha);
        raster.rect((x + 1), (y - 1), 1, 2, color, alpha);

        return;
    }

    const direction = ((tumble === 1) ? 1 : -1);

    raster.blend((x - direction), (y - 1), color, alpha);
    raster.blend(x, (y - 1), color, alpha);
    raster.blend(x, y, color, alpha);
    raster.blend((x + direction), y, dark, alpha);
    raster.blend((x + direction), (y + 1), dark, alpha);
};

export const paintConfetti: AnimatedAuraPainter = (raster, front, scale, time) =>
{
    const pieces = 46;

    for(let i = 0; i < pieces; i++)
    {
        const seed = ((i * 53) + 7);
        const speed = (1 + (i % 2));
        const progress = fract(random(seed) + (time * speed));
        const angle = ((TAU * random(seed + 1)) + (progress * 1.4));

        if(isFront(angle) !== front) continue;

        const radius = ((10 + (16 * random(seed + 2))) * scale);
        const x = ((radius * Math.cos(angle)) + (2.5 * scale * Math.sin(TAU * ((3 * time) + random(seed + 3)))));
        const y = (((-116 + (114 * progress)) * scale) + ((radius / 2) * Math.sin(angle)));
        const tumble = (Math.floor(fract(random(seed + 4) + (time * 4 * speed)) * 4) % 4);

        paintPiece(raster, x, y, tumble, CONFETTI_COLORS[i % CONFETTI_COLORS.length], scale, fade(progress, 0.06, 0.1));
    }

    const streamers = 9;
    const length = ((scale >= 1) ? 15 : 7);

    for(let i = 0; i < streamers; i++)
    {
        const seed = (900 + (i * 41));
        const progress = fract(random(seed) + time);
        const angle = (TAU * random(seed + 1));

        if(isFront(angle) !== front) continue;

        const radius = ((14 + (10 * random(seed + 2))) * scale);
        const startX = (radius * Math.cos(angle));
        const startY = (((-112 + (104 * progress)) * scale) + ((radius / 2) * Math.sin(angle)));
        const color = CONFETTI_COLORS[(i * 3) % CONFETTI_COLORS.length];
        const alpha = fade(progress, 0.08, 0.12);

        let lastX = startX;
        let lastY = startY;

        for(let j = 1; j <= length; j++)
        {
            const nextX = (startX + (2.2 * scale * Math.sin((j * 0.8) + (TAU * 2 * time) + i)));
            const nextY = (startY - (j * ((scale >= 1) ? 1 : 0.5)));

            raster.blendLine(lastX, lastY, nextX, nextY, color, alpha);

            lastX = nextX;
            lastY = nextY;
        }
    }

    if(!front) return;

    const phase = fract(time * 2);
    const burst = (Math.floor(time * 2) % 2);

    if(phase >= 0.32) return;

    const progress = (phase / 0.32);
    const centerX = (((burst === 0) ? -9 : 10) * scale);
    const centerY = (-104 * scale);
    const rays = 10;

    for(let r = 0; r < rays; r++)
    {
        const direction = (((TAU * r) / rays) + (burst * 0.3));
        const distance = ((3 + (16 * progress)) * scale);
        const x = (centerX + (Math.cos(direction) * distance));
        const y = ((centerY + (Math.sin(direction) * distance * 0.8)) + (6 * progress * progress * scale));
        const color = CONFETTI_COLORS[(r + burst) % CONFETTI_COLORS.length];

        raster.blend(x, y, color, (1 - progress));

        if(scale >= 1) raster.blend((x - Math.cos(direction)), (y - (Math.sin(direction) * 0.8)), color, ((1 - progress) * 0.5));
    }

    if(progress < 0.25) raster.disc(centerX, centerY, ((2 * scale * (1 - (progress * 4))) + 0.5), WHITE, 0.9);
};

const BOLT_CORE: AuraColor = [ 255, 255, 255, 255 ];
const BOLT_GLOW: AuraColor = [ 120, 214, 255, 255 ];
const BOLT_HALO: AuraColor = [ 140, 100, 255, 255 ];

const LIGHTNING_STRIKES: { at: number, seed: number }[] = [
    { at: 1, seed: 11 },
    { at: 17, seed: 23 },
    { at: 20, seed: 37 },
    { at: 34, seed: 51 }
];

const LIGHTNING_FLICKER: number[] = [ 1, 0.7, 0, 0.55, 0.25 ];

const glowSegment = (raster: AnimatedAuraRaster, fromX: number, fromY: number, toX: number, toY: number, scale: number, strength: number) =>
{
    const halo = ((scale >= 1) ? 2 : 1);

    for(let offset = -halo; offset <= halo; offset++)
    {
        const distance = Math.abs(offset);

        if(distance === 0) continue;

        const color = ((distance === halo) && (halo > 1)) ? BOLT_HALO : BOLT_GLOW;
        const alpha = (((distance === halo) && (halo > 1)) ? 0.3 : 0.7);

        raster.blendLine((fromX + offset), fromY, (toX + offset), toY, color, (alpha * strength));
    }

    raster.blendLine(fromX, fromY, toX, toY, BOLT_CORE, strength);
};

const boltEnd = (seed: number, scale: number) =>
{
    const side = ((random(seed) < 0.5) ? -1 : 1);

    return { side, x: (side * (16 + (9 * random(seed + 2))) * scale), y: (-3 * scale) };
};

const paintBolt = (raster: AnimatedAuraRaster, seed: number, scale: number, strength: number) =>
{
    const end = boltEnd(seed, scale);
    const startX = (end.side * (6 + (14 * random(seed + 1))) * scale);
    const startY = (-124 * scale);
    const segments = 10;
    const points: number[][] = [ [ startX, startY ] ];

    for(let i = 1; i < segments; i++)
    {
        const s = (i / segments);
        const jitter = ((random(seed + 30 + i) - 0.5) * 10 * scale);

        points.push([ ((startX + ((end.x - startX) * s)) + jitter), (startY + ((end.y - startY) * s)) ]);
    }

    points.push([ end.x, end.y ]);

    for(let i = 0; i < (points.length - 1); i++) glowSegment(raster, points[i][0], points[i][1], points[i + 1][0], points[i + 1][1], scale, strength);

    for(let branch = 0; branch < 2; branch++)
    {
        const from = points[2 + Math.floor(random(seed + 60 + branch) * 5)];

        let x = from[0];
        let y = from[1];

        for(let k = 0; k < 3; k++)
        {
            const nextX = (x + (end.side * (3 + (random(seed + 80 + (branch * 5) + k) * 4)) * scale));
            const nextY = (y + ((4 + (random(seed + 90 + (branch * 5) + k) * 5)) * scale));

            glowSegment(raster, x, y, nextX, nextY, scale, (strength * 0.7));

            x = nextX;
            y = nextY;
        }
    }
};

const paintImpact = (raster: AnimatedAuraRaster, seed: number, scale: number, age: number) =>
{
    const end = boltEnd(seed, scale);
    const alpha = (1 - (age / LIGHTNING_FLICKER.length));

    for(let k = 0; k < 6; k++)
    {
        const angle = (-Math.PI * (0.1 + (0.8 * random(seed + 100 + k))));
        const distance = ((2 + (age * 3)) * scale);
        const x = (end.x + (Math.cos(angle) * distance));
        const y = ((end.y + (Math.sin(angle) * distance)) + (age * age * 0.4 * scale));

        raster.blend(x, y, (((k % 2) === 0) ? BOLT_CORE : BOLT_GLOW), alpha);
    }
};

export const paintLightning: AnimatedAuraPainter = (raster, front, scale, time, frame) =>
{
    LIGHTNING_STRIKES.forEach((strike, index) =>
    {
        const age = (frame - strike.at);

        if((age < 0) || (age >= LIGHTNING_FLICKER.length)) return;

        if(((index % 2) === 1) !== front) return;

        const strength = LIGHTNING_FLICKER[age];

        if(strength > 0) paintBolt(raster, strike.seed, scale, strength);

        paintImpact(raster, strike.seed, scale, age);
    });

    const arcs = 3;

    for(let a = 0; a < arcs; a++)
    {
        const seed = ((frame * 131) + (a * 17) + 3);
        const angle = (TAU * random(seed));

        if(isFront(angle) !== front) continue;

        const radius = ((11 + (4 * random(seed + 1))) * scale);
        const segments = ((scale >= 1) ? 4 : 3);

        let x = (radius * Math.cos(angle));
        let y = ((-(10 + (62 * random(seed + 2))) * scale) + ((radius / 2) * Math.sin(angle)));

        for(let s = 0; s < segments; s++)
        {
            const nextX = (x + ((random(seed + 10 + s) - 0.5) * 6 * scale));
            const nextY = (y + ((random(seed + 20 + s) - 0.5) * 6 * scale));

            glowSegment(raster, x, y, nextX, nextY, (scale * 0.5), 0.85);

            x = nextX;
            y = nextY;
        }
    }

    const sparks = 8;

    for(let i = 0; i < sparks; i++)
    {
        const seed = (700 + (i * 13));
        const angle = (TAU * (random(seed) + (time * (((i % 2) === 0) ? 2 : -3))));

        if(isFront(angle) !== front) continue;

        if(fract(random(seed + 3) + (time * 6)) >= 0.5) continue;

        const radius = ((15 + (6 * random(seed + 1))) * scale);
        const x = (radius * Math.cos(angle));
        const y = ((-(8 + (70 * random(seed + 2))) * scale) + ((radius / 2) * Math.sin(angle)));

        raster.blend(x, y, BOLT_GLOW, 0.9);

        if(scale >= 1) raster.blend(x, (y - 1), BOLT_CORE, 0.7);
    }
};

const GLITCH_COLORS: AuraColor[] = [
    [ 0, 255, 255, 255 ],
    [ 255, 0, 200, 255 ],
    [ 140, 255, 40, 255 ],
    [ 255, 255, 255, 255 ]
];

const SIGNAL_ON: AuraColor = [ 120, 255, 140, 255 ];
const SIGNAL_WEAK: AuraColor = [ 255, 200, 40, 255 ];
const SIGNAL_OFF: AuraColor = [ 96, 96, 108, 255 ];
const SIGNAL_EDGE: AuraColor = [ 24, 24, 32, 255 ];
const SIGNAL_LOST: AuraColor = [ 255, 60, 60, 255 ];
const SIGNAL_CROSS: string[] = [ '#...#', '.#.#.', '..#..', '.#.#.', '#...#' ];
const SIGNAL_CROSS_SMALL: string[] = [ '#.#', '.#.', '#.#' ];

const paintSignal = (raster: AnimatedAuraRaster, scale: number, time: number) =>
{
    const bars = ((time < 0.22) ? 3 : (time < 0.44) ? 2 : (time < 0.62) ? 1 : 0);
    const width = Math.max(1, Math.round(2 * scale));
    const gap = Math.max(1, Math.round(3 * scale));
    const baseY = Math.round(-64 * scale);
    const left = Math.round(-31 * scale);

    for(let k = 0; k < 4; k++)
    {
        const height = Math.max(1, Math.round((2 + (k * 2)) * scale));
        const x = (left + (k * gap));
        const color = ((k < bars) ? ((bars === 1) ? SIGNAL_WEAK : SIGNAL_ON) : SIGNAL_OFF);

        raster.rect((x - 1), ((baseY - height) - 1), (width + 2), (height + 2), SIGNAL_EDGE, 0.7);
        raster.rect(x, (baseY - height), width, height, color, ((k < bars) ? 1 : 0.6));
    }

    if((bars > 0) || (fract(time * 8) >= 0.5)) return;

    const crossX = (left + Math.round(1.5 * gap) + Math.floor(width / 2));
    const crossY = (baseY - Math.round(13 * scale));

    if(scale >= 1) raster.pattern(crossX, crossY, SIGNAL_CROSS, SIGNAL_LOST, SIGNAL_EDGE, 1);
    else raster.pattern(crossX, crossY, SIGNAL_CROSS_SMALL, SIGNAL_LOST, SIGNAL_EDGE, 1);
};

export const paintGlitch: AnimatedAuraPainter = (raster, front, scale, time, frame) =>
{
    const burst = (fract(time * 2) < 0.16);
    const blocks = (burst ? 10 : 4);

    for(let b = 0; b < blocks; b++)
    {
        const seed = ((frame * 211) + (b * 19) + (front ? 7 : 14));

        if(!burst && (random(seed) < 0.35)) continue;

        const x = ((random(seed + 1) - 0.5) * 34 * scale);
        const y = (-(4 + (82 * random(seed + 2))) * scale);
        const width = Math.max(1, Math.round((2 + (6 * random(seed + 3))) * scale));
        const height = Math.max(1, Math.round((1 + (random(seed + 4) * 1.6)) * scale));

        raster.rect(x, y, width, height, GLITCH_COLORS[Math.floor(random(seed + 5) * GLITCH_COLORS.length)], 0.85);
    }

    if(!front) return;

    raster.rect((-17 * scale), ((-96 + (100 * fract(time * 2))) * scale), (34 * scale), 1, [ 120, 255, 255, 255 ], 0.28);

    paintSignal(raster, scale, time);
};

const HEART_LARGE: string[] = [ '.##.##.', '#######', '#######', '.#####.', '..###..', '...#...' ];
const HEART_MEDIUM: string[] = [ '##.##', '#####', '#####', '.###.', '..#..' ];
const HEART_SMALL: string[] = [ '#.#', '###', '.#.' ];
const HEART_COLOR: AuraColor = [ 255, 72, 128, 255 ];
const HEART_OUTLINE: AuraColor = [ 176, 24, 72, 255 ];
const HEART_SHINE: AuraColor = [ 255, 214, 230, 255 ];

export const paintHearts: AnimatedAuraPainter = (raster, front, scale, time) =>
{
    const hearts = 11;

    for(let i = 0; i < hearts; i++)
    {
        const seed = ((i * 61) + 5);
        const progress = fract(random(seed) + time);
        const angle = ((TAU * random(seed + 1)) + (progress * 0.8));

        if(isFront(angle) !== front) continue;

        const radius = ((12 + (12 * random(seed + 2))) * scale);
        const x = ((radius * Math.cos(angle)) + (3 * scale * Math.sin(TAU * ((2 * time) + random(seed + 3)))));
        const y = ((-(24 + (84 * progress)) * scale) + ((radius / 2) * Math.sin(angle)));
        const alpha = fade(progress, 0.12, 0.3);
        const beat = (Math.sin(TAU * ((4 * time) + random(seed + 4))) > 0.55);
        const size = (i % 3);

        let rows: string[] = null;

        if(scale < 1) rows = (((size === 0) && beat) ? HEART_SMALL : null);
        else if(size === 0) rows = (beat ? HEART_LARGE : HEART_MEDIUM);
        else if(size === 1) rows = (beat ? HEART_MEDIUM : HEART_SMALL);
        else rows = HEART_SMALL;

        if(!rows)
        {
            raster.blend(x, y, HEART_COLOR, alpha);

            continue;
        }

        raster.palette(x, y, rows, { '#': HEART_COLOR }, HEART_OUTLINE, alpha);

        if(rows !== HEART_SMALL) raster.blend(((Math.round(x) - Math.floor(rows[0].length / 2)) + 1), ((Math.round(y) - Math.floor(rows.length / 2)) + 1), HEART_SHINE, alpha);
    }

    for(let i = 0; i < 6; i++)
    {
        const seed = (300 + (i * 23));
        const angle = (TAU * random(seed));

        if(isFront(angle) !== front) continue;

        const phase = fract(random(seed + 1) + (time * 3));

        if(phase >= 0.3) continue;

        const radius = ((14 + (10 * random(seed + 2))) * scale);

        twinkle(raster, (radius * Math.cos(angle)), ((-(30 + (70 * random(seed + 3))) * scale) + ((radius / 2) * Math.sin(angle))), HEART_SHINE, scale, (1 - (phase / 0.3)));
    }
};

const STAR_LARGE: string[] = [ '...#...', '..###..', '#######', '.#####.', '..###..', '.##.##.', '.#...#.' ];
const STAR_MEDIUM: string[] = [ '..#..', '.###.', '#####', '.###.', '.#.#.' ];
const GOLD: AuraColor = [ 255, 214, 64, 255 ];
const GOLD_LIGHT: AuraColor = [ 255, 244, 178, 255 ];
const GOLD_DARK: AuraColor = [ 204, 138, 24, 255 ];
const STAR_TRAIL: AuraColor = [ 255, 236, 150, 255 ];

const STAR_ORBITS: { radius: number, height: number, speed: number, count: number, tilt: number, large: boolean }[] = [
    { radius: 22, height: 18, speed: 1, count: 3, tilt: 0.5, large: false },
    { radius: 19, height: 48, speed: -1, count: 3, tilt: 0.35, large: true },
    { radius: 21, height: 78, speed: 2, count: 2, tilt: 0.55, large: false }
];

export const paintStars: AnimatedAuraPainter = (raster, front, scale, time) =>
{
    STAR_ORBITS.forEach((orbit, index) =>
    {
        const point = (angle: number) => [ (orbit.radius * Math.cos(angle) * scale), ((-orbit.height + (orbit.radius * orbit.tilt * Math.sin(angle))) * scale) ];

        for(let k = 0; k < orbit.count; k++)
        {
            const angle = (TAU * (((time * orbit.speed) + (k / orbit.count)) + (index * 0.13)));

            for(let step = 1; step <= 7; step++)
            {
                const trailAngle = (angle - (Math.sign(orbit.speed) * step * 0.13));

                if(isFront(trailAngle) !== front) continue;

                const trail = point(trailAngle);

                raster.blend(trail[0], trail[1], STAR_TRAIL, ((1 - (step / 8)) * 0.7));
            }

            if(isFront(angle) !== front) continue;

            const position = point(angle);

            if(scale < 1)
            {
                raster.pattern(position[0], position[1], PLUS, GOLD, GOLD_DARK, 1);

                continue;
            }

            raster.palette(position[0], position[1], (orbit.large ? STAR_LARGE : STAR_MEDIUM), { '#': GOLD }, GOLD_DARK, 1);
            raster.blend(position[0], position[1], GOLD_LIGHT, 1);
        }
    });

    for(let i = 0; i < 16; i++)
    {
        const seed = (400 + (i * 29));
        const angle = (TAU * random(seed));

        if(isFront(angle) !== front) continue;

        const phase = fract(random(seed + 1) + (time * 3));

        if(phase >= 0.35) continue;

        const radius = ((13 + (12 * random(seed + 2))) * scale);

        twinkle(raster, (radius * Math.cos(angle)), ((-(10 + (80 * random(seed + 3))) * scale) + ((radius / 2) * Math.sin(angle))), GOLD_LIGHT, scale, (1 - (phase / 0.35)));
    }
};

const GLYPHS: string[][] = [
    [ '###', '#.#', '#.#', '#.#', '###' ],
    [ '.#.', '##.', '.#.', '.#.', '###' ],
    [ '###', '..#', '###', '#..', '###' ],
    [ '###', '..#', '.##', '..#', '###' ],
    [ '#.#', '#.#', '###', '..#', '..#' ],
    [ '###', '#..', '###', '..#', '###' ],
    [ '#..', '###', '.#.', '##.', '..#' ],
    [ '###', '.#.', '###', '.#.', '#.#' ],
    [ '..#', '.#.', '###', '#.#', '#.#' ],
    [ '#.#', '.#.', '###', '.#.', '.#.' ]
];

const MATRIX_HEAD: AuraColor = [ 220, 255, 220, 255 ];
const MATRIX_BRIGHT: AuraColor = [ 60, 255, 120, 255 ];
const MATRIX_DIM: AuraColor = [ 20, 190, 70, 255 ];

export const paintMatrix: AnimatedAuraPainter = (raster, front, scale, time, frame) =>
{
    const columns = 10;
    const cell = ((scale >= 1) ? 7 : 4);
    const trail = 8;

    for(let c = 0; c < columns; c++)
    {
        const seed = ((c * 73) + 9);
        const angle = (((TAU * c) / columns) + (random(seed) * 0.4));

        if(isFront(angle) !== front) continue;

        const radius = ((17 + (6 * random(seed + 1))) * scale);
        const x = (radius * Math.cos(angle));
        const depth = ((radius / 2) * Math.sin(angle));
        const head = fract(random(seed + 2) + (time * (1 + (c % 2))));
        const headY = (((-128 + (150 * head)) * scale) + depth);

        for(let t = 0; t < trail; t++)
        {
            const y = (headY - (t * cell));

            if((y < (-122 * scale)) || (y > ((2 * scale) + depth))) continue;

            const color = ((t === 0) ? MATRIX_HEAD : (t < 3) ? MATRIX_BRIGHT : MATRIX_DIM);
            const alpha = (((t === 0) ? 1 : (1 - (t / trail))) * (front ? 0.6 : 1));

            if(scale < 1)
            {
                raster.blend(x, y, color, alpha);
                raster.blend(x, (y + 1), color, (alpha * 0.6));

                continue;
            }

            const glyph = GLYPHS[Math.floor(random((seed * 31) + (t * 7) + (Math.floor(frame / 3) * 101)) * GLYPHS.length)];

            raster.palette(x, y, glyph, { '#': color }, null, alpha);
        }
    }
};

const BUBBLE_RIM: AuraColor = [ 150, 222, 255, 255 ];
const BUBBLE_FILL: AuraColor = [ 200, 238, 255, 255 ];
const BUBBLE_SIZES: number[] = [ 2, 3, 4.5, 2.5 ];

export const paintBubbles: AnimatedAuraPainter = (raster, front, scale, time) =>
{
    const bubbles = 22;

    for(let i = 0; i < bubbles; i++)
    {
        const seed = ((i * 47) + 3);
        const progress = fract(random(seed) + (time * (1 + (i % 2))));
        const angle = ((TAU * random(seed + 1)) + (progress * 0.6));

        if(isFront(angle) !== front) continue;

        const radius = ((10 + (14 * random(seed + 2))) * scale);
        const size = (BUBBLE_SIZES[i % BUBBLE_SIZES.length] * scale);
        const x = ((radius * Math.cos(angle)) + (2.5 * scale * Math.sin(TAU * ((3 * time) + random(seed + 3)))));
        const y = ((-(4 + (100 * progress)) * scale) + ((radius / 2) * Math.sin(angle)));

        if(progress > 0.9)
        {
            const pop = ((progress - 0.9) / 0.1);

            for(let d = 0; d < 4; d++)
            {
                const direction = (((d * Math.PI) / 2) + 0.6);
                const distance = (size + (2 * pop * scale));

                raster.blend((x + (Math.cos(direction) * distance)), (y + (Math.sin(direction) * distance)), BUBBLE_RIM, (1 - pop));
            }

            continue;
        }

        const alpha = fade(progress, 0.1, 0.1);

        if(size < 1.2)
        {
            raster.blend(x, y, BUBBLE_RIM, alpha);

            continue;
        }

        raster.disc(x, y, (size - 0.5), BUBBLE_FILL, (0.26 * alpha));
        raster.ring(x, y, size, BUBBLE_RIM, (0.9 * alpha));
        raster.blend((x - (size * 0.45)), (y - (size * 0.45)), WHITE, alpha);
    }
};

const COIN_FACE: AuraColor = [ 255, 204, 48, 255 ];
const COIN_RIM: AuraColor = [ 196, 128, 12, 255 ];
const COIN_EDGE: AuraColor = [ 222, 150, 24, 255 ];
const COIN_SHINE: AuraColor = [ 255, 248, 200, 255 ];
const COIN_WIDTHS: number[] = [ 5, 4, 3, 1, 3, 4 ];
const SMALL_COIN_WIDTHS: number[] = [ 3, 2, 1, 1, 1, 2 ];

const paintCoin = (raster: AnimatedAuraRaster, x: number, y: number, width: number, height: number, alpha: number) =>
{
    const left = (Math.round(x) - Math.floor(width / 2));
    const top = (Math.round(y) - Math.floor(height / 2));

    for(let row = 0; row < height; row++)
    {
        for(let column = 0; column < width; column++)
        {
            const corner = (((row === 0) || (row === (height - 1))) && ((column === 0) || (column === (width - 1))));

            if(corner && (width >= 3)) continue;

            const edge = ((column === 0) || (column === (width - 1)) || (row === 0) || (row === (height - 1)));
            const color = ((width === 1) ? COIN_EDGE : (edge ? COIN_RIM : COIN_FACE));

            raster.blend((left + column), (top + row), color, alpha);
        }
    }

    if(width >= 4) raster.blend((left + 1), (top + 1), COIN_SHINE, alpha);
};

export const paintCoins: AnimatedAuraPainter = (raster, front, scale, time) =>
{
    const coins = 26;

    for(let i = 0; i < coins; i++)
    {
        const seed = ((i * 59) + 13);
        const speed = (1 + (i % 2));
        const progress = fract(random(seed) + (time * speed));
        const angle = (TAU * random(seed + 1));

        if(isFront(angle) !== front) continue;

        const radius = ((10 + (15 * random(seed + 2))) * scale);
        const x = (radius * Math.cos(angle));
        const y = (((-118 + (112 * progress)) * scale) + ((radius / 2) * Math.sin(angle)));
        const alpha = fade(progress, 0.06, 0.18);
        const spin = (Math.floor(fract(random(seed + 3) + (time * 4 * speed)) * 6) % 6);
        const width = ((scale >= 1) ? COIN_WIDTHS : SMALL_COIN_WIDTHS)[spin];

        paintCoin(raster, x, y, width, ((scale >= 1) ? 5 : 3), alpha);

        if((spin === 0) && (scale >= 1)) twinkle(raster, (x + 3), (y - 3), COIN_SHINE, scale, (alpha * 0.8));
    }
};

const BUTTERFLY_OPEN: string[] = [ '##...##', '#w#B#w#', '###B###', '.##B##.', '.#...#.' ];
const BUTTERFLY_HALF: string[] = [ '#...#', '##B##', '.#B#.', '.#B#.', '.....' ];
const BUTTERFLY_CLOSED: string[] = [ '.#.#.', '.#.#.', '.#B#.', '..B..', '.....' ];
const BUTTERFLY_SMALL_OPEN: string[] = [ '#.#', '.#.' ];
const BUTTERFLY_SMALL_CLOSED: string[] = [ '.#.', '.#.' ];
const BUTTERFLY_BODY: AuraColor = [ 60, 40, 60, 255 ];
const BUTTERFLY_OUTLINE: AuraColor = [ 40, 28, 56, 255 ];
const BUTTERFLY_DUST: AuraColor = [ 255, 255, 220, 255 ];
const BUTTERFLY_WINGS: AuraColor[][] = [
    [ [ 80, 160, 255, 255 ], [ 255, 255, 255, 255 ] ],
    [ [ 255, 150, 40, 255 ], [ 255, 240, 200, 255 ] ],
    [ [ 255, 110, 190, 255 ], [ 255, 255, 255, 255 ] ],
    [ [ 160, 232, 70, 255 ], [ 255, 255, 200, 255 ] ],
    [ [ 170, 110, 255, 255 ], [ 240, 220, 255, 255 ] ],
    [ [ 60, 220, 220, 255 ], [ 255, 255, 255, 255 ] ],
    [ [ 255, 216, 60, 255 ], [ 255, 140, 40, 255 ] ]
];
const BUTTERFLY_HEIGHTS: number[] = [ 30, 52, 72, 44, 62, 22, 84 ];
const BUTTERFLY_RADII: number[] = [ 18, 22, 17, 24, 20, 23, 16 ];

export const paintButterflies: AnimatedAuraPainter = (raster, front, scale, time) =>
{
    BUTTERFLY_WINGS.forEach((wings, b) =>
    {
        const seed = ((b * 89) + 21);
        const direction = (((b % 2) === 0) ? 1 : -1);
        const angle = (TAU * ((time * direction) + (b / BUTTERFLY_WINGS.length)));
        const radius = ((BUTTERFLY_RADII[b] + (5 * Math.sin(TAU * ((2 * time) + random(seed))))) * scale);
        const height = ((BUTTERFLY_HEIGHTS[b] + (8 * Math.sin(TAU * ((2 * time) + random(seed + 1))))) * scale);
        const place = (at: number) => [ (radius * Math.cos(at)), (-height + ((radius / 2) * Math.sin(at))) ];

        for(let k = 1; k <= 2; k++)
        {
            const trailAngle = (angle - (direction * k * 0.18));

            if(isFront(trailAngle) !== front) continue;

            const trail = place(trailAngle);

            raster.blend(trail[0], (trail[1] + k), BUTTERFLY_DUST, (0.5 / k));
        }

        if(isFront(angle) !== front) return;

        const position = place(angle);
        const flap = (Math.floor(fract((time * 16) + random(seed + 2)) * 3) % 3);
        const colors = { '#': wings[0], 'w': wings[1], 'B': BUTTERFLY_BODY };

        if(scale < 1)
        {
            raster.palette(position[0], position[1], ((flap === 0) ? BUTTERFLY_SMALL_OPEN : BUTTERFLY_SMALL_CLOSED), colors, null, 1);

            return;
        }

        raster.palette(position[0], position[1], [ BUTTERFLY_OPEN, BUTTERFLY_HALF, BUTTERFLY_CLOSED ][flap], colors, BUTTERFLY_OUTLINE, 0.95);
    });
};
