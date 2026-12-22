import { IRoomRenderingCanvas } from '@volt/api';
import { GetRenderer } from '@volt/utils';
import { BLEND_MODES, ColorMatrixFilter, Container, Filter, Graphics, RenderTexture, Sprite, Texture } from 'pixi.js';
import { BoxBlurFilter } from './BoxBlurFilter';
import { CinematicDarkness, DARKNESS_INNER_RATIOS, darknessEdgeOpacity } from './CinematicDarkness';
import { CinematicEffect, CinematicEffectType } from './CinematicEffect';

const BLUR_RESOLUTION = 0.25;
const BLUR_PADDING = 10;
const BLUR_QUALITY = 2;
const VIGNETTE_BAND = 0.24;

// The alpha row ignores the sprite alpha, so the darkness opacity goes into the matrix.
const lightToDarkness = (opacity: number): number[] => [ 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -opacity, 0, 0, 0, opacity ];

const createRampTexture = (vertical: boolean): Texture =>
{
    const canvas = document.createElement('canvas');

    canvas.width = vertical ? 1 : 256;
    canvas.height = vertical ? 256 : 1;

    const context = canvas.getContext('2d');
    const gradient = context.createLinearGradient(0, 0, vertical ? 0 : 256, vertical ? 256 : 0);

    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, canvas.width, canvas.height);

    return Texture.from({ resource: canvas, scaleMode: 'linear' });
};

/** A black square with the radial hole of the darkness: clear in the middle, black from the ellipse edge on. */
const createHoleTexture = (innerRatio: number): Texture =>
{
    const size = 256;
    const half = size / 2;
    const canvas = document.createElement('canvas');

    canvas.width = size;
    canvas.height = size;

    const context = canvas.getContext('2d');
    const gradient = context.createRadialGradient(half, half, 0, half, half, half);

    if(innerRatio >= 254)
    {
        gradient.addColorStop(0, 'rgba(0,0,0,0)');
        gradient.addColorStop(0.999, 'rgba(0,0,0,0)');
        gradient.addColorStop(1, 'rgba(0,0,0,1)');
    }
    else
    {
        if(innerRatio > 0) gradient.addColorStop(0, 'rgba(0,0,0,0)');

        const steps = Math.min(13, 255 - innerRatio);

        for(let i = 0; i <= steps; i++)
        {
            const ratio = i / steps;

            gradient.addColorStop(Math.round(innerRatio + (255 - innerRatio) * ratio) / 255, `rgba(0,0,0,${ darknessEdgeOpacity(ratio) })`);
        }
    }

    context.fillStyle = gradient;
    context.fillRect(0, 0, size, size);

    return Texture.from({ resource: canvas, scaleMode: 'linear' });
};

/**
 * The cinematic layers over one room canvas, in this order above the room: the blurred room, the darkness and
 * the camera effects.
 */
export class CinematicCameraLayers
{
    private _canvas: IRoomRenderingCanvas;
    private _root: Container = new Container();

    private _blurSprite: Sprite = new Sprite();
    private _blurTexture: RenderTexture = null;
    private _blurFullTexture: RenderTexture = null;
    private _blurHalfTexture: RenderTexture = null;
    private _blurHalfSprite: Sprite = new Sprite();
    private _blurQuarterSprite: Sprite = new Sprite();
    private _blurHalfStep: Container = new Container();
    private _blurQuarterStep: Container = new Container();
    private _blurFilters: BoxBlurFilter[] = Array.from({ length: BLUR_QUALITY * 2 }, (_, index) => new BoxBlurFilter((index % 2) === 0));
    private _blur: number = 0;
    private _roomAlpha: number = 1;

    private _darkness: Container = new Container();
    private _darknessRects: Graphics = new Graphics();
    private _darknessHole: Sprite = new Sprite();
    private _holeTextures = new Map<number, Texture>();
    private _holeRatio: number = -1;
    private _darknessObjects: Sprite = new Sprite();
    private _lightToDarkness: ColorMatrixFilter = null;
    private _maskTexture: RenderTexture = null;
    private _lightTexture: RenderTexture = null;
    private _lightScene: Container = new Container();
    private _lightWhite: Sprite = new Sprite(Texture.WHITE);
    private _lightMask: Sprite = new Sprite();
    private _silhouettes: ColorMatrixFilter[] = [];

    private _effects: Container = new Container();
    private _effectSprites: Sprite[] = [];
    private _effectSpriteCount: number = 0;
    private _effectLines: Graphics = new Graphics();
    private _horizontalRamp: Texture = null;
    private _verticalRamp: Texture = null;

    constructor(canvas: IRoomRenderingCanvas)
    {
        this._canvas = canvas;
        this._root.label = 'cinematic';
        this._root.eventMode = 'none';

        this._blurSprite.visible = false;
        this._blurHalfSprite.scale.set(0.5);
        this._blurQuarterSprite.scale.set(0.5);
        this._blurQuarterSprite.filters = this._blurFilters;
        // A render root only draws its children, so each step sprite sits in a container.
        this._blurHalfStep.addChild(this._blurHalfSprite);
        this._blurQuarterStep.addChild(this._blurQuarterSprite);
        this._blurSprite.scale.set(1 / BLUR_RESOLUTION);
        this._blurSprite.position.set(-BLUR_PADDING / BLUR_RESOLUTION);

        this._darkness.visible = false;
        this._darkness.addChild(this._darknessRects, this._darknessHole);
        this._darknessObjects.visible = false;
        this._lightToDarkness = this.createColorMatrix(lightToDarkness(1));
        this._darknessObjects.filters = [ this._lightToDarkness ];
        // Both layers are opaque here, so per-channel max is the Flash "lighten" blend.
        this._lightMask.blendMode = 'max';

        this._effects.addChild(this._effectLines);

        this._root.addChild(this._blurSprite, this._darkness, this._darknessObjects, this._effects);

        canvas.master.addChild(this._root);
    }

    public dispose(): void
    {
        this.setBlur(0);
        this._root.destroy({ children: true });
        this._blurHalfStep.destroy({ children: true });
        this._blurQuarterStep.destroy({ children: true });
        this._maskTexture?.destroy(true);
        this._lightTexture?.destroy(true);
        this._lightScene.destroy({ children: true });

        for(const texture of this._holeTextures.values()) texture.destroy(true);

        this._horizontalRamp?.destroy(true);
        this._verticalRamp?.destroy(true);
        this._holeTextures.clear();
        this._canvas = null;
    }

    public get root(): Container
    {
        return this._root;
    }

    /** Draws the effects of this frame; `width` and `height` are the view size, `backgroundColor` fills the blur under the room. */
    public renderEffects(effects: CinematicEffect[], width: number, height: number, backgroundColor: number): void
    {
        this._effectSpriteCount = 0;
        this._effectLines.clear();

        let blur = 0;
        let linesIndex = 0;

        for(const effect of effects)
        {
            const amount = effect.opacity * effect.strength;

            switch(effect.type)
            {
                case CinematicEffectType.DAMAGE:
                    this.vignette(0xD41010, amount * 0.9, width, height);
                    break;
                case CinematicEffectType.POISON:
                    this.fill(0x68A523, amount * 0.15, width, height);
                    this.vignette(0x30B024, amount * (0.45 + 0.2 * Math.sin(effect.time * 0.005)), width, height);
                    break;
                case CinematicEffectType.FLASH:
                    this.fill(0xFFFFFF, amount * 0.7, width, height);
                    break;
                case CinematicEffectType.HEAL:
                    this.fill(0xD8FFDE, amount * 0.15, width, height);
                    this.vignette(0xB2FFD3, amount * 0.7, width, height);
                    break;
                case CinematicEffectType.SHOCK: {
                    const pulse = 0.25 + 0.75 * Math.abs(Math.sin(effect.time * 0.065));

                    this.fill(0xC9F9FF, amount * pulse * 0.2, width, height);
                    this.vignette(0x7EEAFF, amount * pulse, width, height);
                    this.electricEdges(effect.time, amount * pulse, width, height);
                    linesIndex = this._effectSpriteCount;
                    break;
                }
                case CinematicEffectType.LOW_HEALTH: {
                    const phase = effect.time * Math.PI * 2 / 1000;
                    const beat = Math.pow(Math.max(0, Math.sin(phase)), 8) + 0.65 * Math.pow(Math.max(0, Math.sin(phase - 1.2)), 14);

                    this.vignette(0x9B0014, amount * Math.min(1, 0.18 + beat), width, height);
                    break;
                }
                case CinematicEffectType.BLUR:
                    blur = amount * 20;
                    break;
            }
        }

        for(let i = this._effectSpriteCount; i < this._effectSprites.length; i++) this._effectSprites[i].visible = false;

        this._effects.setChildIndex(this._effectLines, linesIndex);

        this.setBlur(blur);
        this.renderBlur(width, height, backgroundColor);
    }

    /**
     * Draws the darkness. `center` is null when there is no target: the whole view is dark. `objectStrengths` maps a
     * room object instance id to how much it is lit, for the shapes that light objects.
     */
    public renderDarkness(darkness: CinematicDarkness, center: { x: number; y: number }, radiusX: number, width: number, height: number, objectStrengths: Map<number, number>): void
    {
        if(!darkness || darkness.opacity <= 0)
        {
            this._darkness.visible = false;
            this._darknessObjects.visible = false;

            return;
        }

        const rects = this._darknessRects;

        rects.clear();

        if(!center)
        {
            rects.rect(0, 0, width, height).fill(0x000000);
            this._darknessHole.visible = false;
        }
        else
        {
            const radiusY = radiusX * darkness.verticalScale;
            const left = Math.floor(center.x - radiusX);
            const top = Math.floor(center.y - radiusY);
            const right = Math.ceil(center.x + radiusX);
            const bottom = Math.ceil(center.y + radiusY);
            const hole = this._darknessHole;

            this.setHoleTexture(Math.round(darkness.innerRatio));
            hole.visible = true;
            hole.position.set(left, top);
            hole.width = Math.max(1, right - left);
            hole.height = Math.max(1, bottom - top);

            const bandTop = Math.max(0, Math.min(height, top));
            const bandBottom = Math.max(0, Math.min(height, bottom));

            if(bandTop > 0) rects.rect(0, 0, width, bandTop);
            if(bandBottom < height) rects.rect(0, bandBottom, width, height - bandBottom);

            if(bandBottom > bandTop)
            {
                if(left > 0) rects.rect(0, bandTop, Math.min(width, left), bandBottom - bandTop);
                if(right < width) rects.rect(Math.max(0, right), bandTop, width - Math.max(0, right), bandBottom - bandTop);
            }

            rects.fill(0x000000);
        }

        if(darkness.lightsObjects && center && objectStrengths && this.renderLitObjects(objectStrengths, width, height))
        {
            this._darkness.visible = false;
            this._darknessObjects.visible = true;
            this._lightToDarkness.matrix = lightToDarkness(darkness.opacity) as ColorMatrixFilter['matrix'];

            return;
        }

        this._darknessObjects.visible = false;
        this._darkness.visible = true;
        this._darkness.alpha = darkness.opacity;
    }

    /** White, then the darkness, then the object mask with "lighten"; the filter turns light into darkness alpha. */
    private renderLitObjects(objectStrengths: Map<number, number>, width: number, height: number): boolean
    {
        const renderer = GetRenderer();
        const display = this._canvas?.display;

        if(!renderer || !display) return false;

        const w = Math.max(1, Math.ceil(width));
        const h = Math.max(1, Math.ceil(height));

        this._maskTexture = this.ensureTexture(this._maskTexture, w, h);
        this._lightTexture = this.ensureTexture(this._lightTexture, w, h);

        this.renderObjectMask(display, objectStrengths, this._maskTexture);

        this._lightWhite.width = w;
        this._lightWhite.height = h;
        this._lightMask.texture = this._maskTexture;
        this._darkness.alpha = 1;
        this._darkness.visible = true;

        const parent = this._darkness.parent;
        const index = parent.getChildIndex(this._darkness);

        this._lightScene.addChild(this._lightWhite, this._darkness, this._lightMask);

        renderer.render({ container: this._lightScene, target: this._lightTexture, clear: true });

        this._lightScene.removeChild(this._darkness);
        parent.addChildAt(this._darkness, index);

        this._darknessObjects.texture = this._lightTexture;

        return true;
    }

    /** Every room sprite as a grey silhouette of its light strength, unlit ones black, in draw order. */
    private renderObjectMask(display: Container, objectStrengths: Map<number, number>, target: RenderTexture): void
    {
        const saved: { sprite: Sprite; tint: number; filters: readonly Filter[] | Filter; visible: boolean; blendMode: BLEND_MODES }[] = [];

        for(const child of display.children)
        {
            if(!(child instanceof Sprite)) continue;

            saved.push({ sprite: child, tint: child.tint, filters: child.filters, visible: child.visible, blendMode: child.blendMode });

            if(child.blendMode === 'add')
            {
                child.visible = false;

                continue;
            }

            const level = Math.round((objectStrengths.get(Number(child.label)) ?? 0) * 255);

            child.blendMode = 'normal';

            if(level > 0)
            {
                child.tint = 0xFFFFFF;
                child.filters = [ this.getSilhouette(level) ];
            }
            else
            {
                child.tint = 0x000000;
                child.filters = null;
            }
        }

        const mask = display.mask;
        const alpha = display.alpha;

        display.mask = null;
        display.alpha = 1;

        GetRenderer().render({ container: display, target, clear: true, clearColor: [ 0, 0, 0, 1 ] });

        display.mask = mask;
        display.alpha = alpha;

        for(const entry of saved)
        {
            entry.sprite.tint = entry.tint;
            entry.sprite.filters = entry.filters as Filter[];
            entry.sprite.visible = entry.visible;
            entry.sprite.blendMode = entry.blendMode;
        }
    }

    private getSilhouette(level: number): ColorMatrixFilter
    {
        let filter = this._silhouettes[level];

        if(!filter)
        {
            const value = Math.min(255, level) / 255;

            filter = this.createColorMatrix([ 0, 0, 0, 0, value, 0, 0, 0, 0, value, 0, 0, 0, 0, value, 0, 0, 0, 1, 0 ]);
            this._silhouettes[level] = filter;
        }

        return filter;
    }

    private createColorMatrix(matrix: number[]): ColorMatrixFilter
    {
        const filter = new ColorMatrixFilter();

        filter.matrix = matrix as ColorMatrixFilter['matrix'];

        return filter;
    }

    private ensureTexture(texture: RenderTexture, width: number, height: number): RenderTexture
    {
        if(texture && (texture.width === width) && (texture.height === height)) return texture;

        texture?.destroy(true);

        return RenderTexture.create({ width, height, scaleMode: 'linear' });
    }

    /** Keeps the textures of the edge options; one of a step between them goes away with the next step. */
    private setHoleTexture(innerRatio: number): void
    {
        if(innerRatio === this._holeRatio) return;

        if(!this._holeTextures.has(innerRatio)) this._holeTextures.set(innerRatio, createHoleTexture(innerRatio));

        this._darknessHole.texture = this._holeTextures.get(innerRatio);

        if(this._holeTextures.has(this._holeRatio) && !DARKNESS_INNER_RATIOS.includes(this._holeRatio))
        {
            this._holeTextures.get(this._holeRatio).destroy(true);
            this._holeTextures.delete(this._holeRatio);
        }

        this._holeRatio = innerRatio;
    }

    private setBlur(blur: number): void
    {
        if(this._blur === 0 && blur === 0) return;

        const display = this._canvas?.display;

        if(blur === 0)
        {
            if(display) display.alpha = this._roomAlpha;

            this._blurSprite.visible = false;
            this.disposeBlurTextures();
        }
        else
        {
            if(this._blur === 0 && display) this._roomAlpha = display.alpha;

            for(const filter of this._blurFilters) filter.size = blur * BLUR_RESOLUTION;
        }

        this._blur = blur;
    }

    private disposeBlurTextures(): void
    {
        this._blurTexture?.destroy(true);
        this._blurFullTexture?.destroy(true);
        this._blurHalfTexture?.destroy(true);
        this._blurTexture = null;
        this._blurFullTexture = null;
        this._blurHalfTexture = null;
    }

    /**
     * The room drawn at full size, halved twice with linear filtering, box blurred at a quarter of its size and scaled
     * back up over the room. One straight quarter-size draw would skip pixels instead of averaging them.
     */
    private renderBlur(width: number, height: number, backgroundColor: number): void
    {
        if(this._blur === 0) return;

        const renderer = GetRenderer();
        const display = this._canvas?.display;

        if(!renderer || !display) return;

        const w = Math.max(1, Math.ceil(width * BLUR_RESOLUTION)) + (BLUR_PADDING * 2);
        const h = Math.max(1, Math.ceil(height * BLUR_RESOLUTION)) + (BLUR_PADDING * 2);

        this._blurFullTexture = this.ensureTexture(this._blurFullTexture, w * 4, h * 4);
        this._blurHalfTexture = this.ensureTexture(this._blurHalfTexture, w * 2, h * 2);
        this._blurTexture = this.ensureTexture(this._blurTexture, w, h);

        const transform = display.localTransform.clone();

        transform.translate(BLUR_PADDING / BLUR_RESOLUTION, BLUR_PADDING / BLUR_RESOLUTION);

        const mask = display.mask;
        const alpha = display.alpha;

        display.mask = null;
        display.alpha = 1;

        renderer.render({ container: display, target: this._blurFullTexture, clear: true, clearColor: [ ((backgroundColor >> 16) & 0xFF) / 255, ((backgroundColor >> 8) & 0xFF) / 255, (backgroundColor & 0xFF) / 255, 1 ], transform });

        display.mask = mask;
        display.alpha = alpha;

        this._blurHalfSprite.texture = this._blurFullTexture;
        renderer.render({ container: this._blurHalfStep, target: this._blurHalfTexture, clear: true });

        this._blurQuarterSprite.texture = this._blurHalfTexture;
        renderer.render({ container: this._blurQuarterStep, target: this._blurTexture, clear: true });

        const blend = Math.min(1, this._blur * BLUR_RESOLUTION);

        this._blurSprite.texture = this._blurTexture;
        this._blurSprite.visible = true;
        this._blurSprite.alpha = this._roomAlpha * blend;

        display.alpha = (blend === 1) ? 0 : this._roomAlpha;
    }

    private nextEffectSprite(texture: Texture): Sprite
    {
        let sprite = this._effectSprites[this._effectSpriteCount];

        if(!sprite)
        {
            sprite = new Sprite();
            this._effectSprites.push(sprite);
            this._effects.addChild(sprite);
        }

        this._effectSpriteCount++;

        sprite.texture = texture;
        sprite.visible = true;
        sprite.scale.set(1);
        sprite.rotation = 0;

        return sprite;
    }

    private fill(color: number, alpha: number, width: number, height: number): void
    {
        const sprite = this.nextEffectSprite(Texture.WHITE);

        sprite.tint = color;
        sprite.alpha = Math.max(0, Math.min(1, alpha));
        sprite.position.set(0, 0);
        sprite.width = width;
        sprite.height = height;
    }

    /** Four linear gradients, one from each edge inwards. */
    private vignette(color: number, alpha: number, width: number, height: number): void
    {
        if(!this._horizontalRamp) this._horizontalRamp = createRampTexture(false);
        if(!this._verticalRamp) this._verticalRamp = createRampTexture(true);

        const band = Math.min(width, height) * VIGNETTE_BAND;
        const value = Math.max(0, Math.min(1, alpha));
        const bands: [ Texture, number, number, number, number, boolean ][] = [
            [ this._verticalRamp, 0, 0, width, band, false ],
            [ this._verticalRamp, 0, height, width, band, true ],
            [ this._horizontalRamp, 0, 0, band, height, false ],
            [ this._horizontalRamp, width, 0, band, height, true ]
        ];

        for(const [ texture, x, y, w, h, mirrored ] of bands)
        {
            const sprite = this.nextEffectSprite(texture);

            sprite.tint = color;
            sprite.alpha = value;
            sprite.position.set(x, y);
            sprite.width = w;
            sprite.height = h;

            if(mirrored)
            {
                if(texture === this._horizontalRamp) sprite.scale.x *= -1;
                else sprite.scale.y *= -1;
            }
        }
    }

    private electricEdges(time: number, alpha: number, width: number, height: number): void
    {
        const lines = this._effectLines;

        for(let side = 0; side < 2; side++)
        {
            const x = (side === 0) ? 12 : (width - 12);

            lines.moveTo(x, 0);

            for(let y = 24; y < height; y += 24) lines.lineTo(x + Math.sin(y * 2.13 + time * 0.04) * 10, y);
        }

        lines.stroke({ width: 2, color: 0xC5FBFF, alpha: Math.max(0, Math.min(1, alpha * 0.8)) });
    }
}
