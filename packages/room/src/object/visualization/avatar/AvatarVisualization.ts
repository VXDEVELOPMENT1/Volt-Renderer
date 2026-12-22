import { AlphaTolerance, AvatarAction, AvatarGuideStatus, AvatarScaleType, AvatarSetType, IAdvancedMap, IAvatarEffectListener, IAvatarImage, IAvatarImageListener, IGraphicAsset, IObjectVisualizationData, IRoomGeometry, IRoomObject, IRoomObjectModel, IRoomObjectSprite, IRoomObjectVariableFxPile, IRoomObjectVariableFxPileHolder, RoomObjectSpriteType, RoomObjectVariable } from '@volt/api';
import { GetAssetManager } from '@volt/assets';
import { GetAvatarRenderManager, IsAvatarBadgeEffect } from '@volt/avatar';
import { AdvancedMap, TextureUtils } from '@volt/utils';
import { Filter, Rectangle, Sprite, Texture } from 'pixi.js';
import { RoomObjectSpriteVisualization } from '../RoomObjectSpriteVisualization';
import { usesWiredHighlightCompositeSilhouette, WiredHighlightFilterCache } from '../WiredHighlightFilters';
import { WiredHighlightSilhouette } from '../WiredHighlightSilhouette';
import { HalfSizeTextureCache } from '../HalfSizeTexture';
import { VariableFxPileSprite } from '../VariableFxPileSprite';
import { AvatarAuraFilter } from './AvatarAuraFilter';
import { AvatarCompositeBudget } from './AvatarCompositeBudget';
import { AvatarGlitchFilter } from './AvatarGlitchFilter';
import { AvatarVisualizationData } from './AvatarVisualizationData';
import { AnimatedAuraAddition, AnimatedAuraFrames, AuraFilterAddition, ExpressionAdditionFactory, FloatingIdleZAddition, GameClickTargetAddition, GuideStatusBubbleAddition, HabbiconBubbleAddition, IAvatarAddition, MutedBubbleAddition, NumberBubbleAddition, TypingBubbleAddition } from './additions';

export class AvatarVisualization extends RoomObjectSpriteVisualization implements IAvatarImageListener, IAvatarEffectListener, IRoomObjectVariableFxPileHolder
{
    private static VARIABLE_FX_STACK_BOTTOM_LARGE: number = -86;
    private static VARIABLE_FX_STACK_BOTTOM_SMALL: number = -45;
    private static AVATAR: string = 'avatar';
    private static FLOATING_IDLE_Z_ID: number = 1;
    private static TYPING_BUBBLE_ID: number = 2;
    private static EXPRESSION_ID: number = 3;
    private static NUMBER_BUBBLE_ID: number = 4;
    private static GAME_CLICK_TARGET_ID: number = 5;
    private static MUTED_BUBBLE_ID: number = 6;
    private static GUIDE_BUBBLE_ID: number = 7;
    private static HABBICON_BUBBLE_ID: number = 8;
    private static AURA_FLOOR_ID: number = 9;
    private static AURA_BACK_ID: number = 10;
    private static AURA_FRONT_ID: number = 11;
    private static AURA_FILTER_ID: number = 12;
    private static AURA_FILTER_RELEASE_DELAY: number = 2000;
    private static OWN_USER_ID: number = 4;
    private static UPDATE_TIME_INCREASER: number = 41;
    private static AVATAR_LAYER_ID: number = 0;
    /** Small avatars draw h_-only effect art resampled to half size (AIR); bounded so a session cannot grow it forever. */
    private static HALF_SIZE_EFFECT_TEXTURES: HalfSizeTextureCache = new HalfSizeTextureCache(512);
    private static SHADOW_LAYER_ID: number = 1;
    private static SNOWBOARDING_EFFECT: number = 97;
    private static FREEZE_EFFECT: number = 218;
    private static INITIAL_RESERVED_SPRITES: number = 2;
    private static ANIMATION_FRAME_UPDATE_INTERVAL: number = 2;
    private static DEFAULT_CANVAS_OFFSETS: number[] = [0, 0, 0];
    private static MAX_EFFECT_CACHE: number = 2;
    private static SPRITE_INDEX_AVATAR: number = 0;
    private static BASE_Y_SCALE: number = 1000;
    private static AVATAR_SPRITE_DEFAULT_DEPTH: number = -0.01;
    private static AVATAR_OWN_DEPTH_ADJUST: number = 0.001;
    private static AVATAR_SPRITE_LAYING_DEPTH: number = -0.409;
    private static AVATAR_SPRITE_LAYING_INSIDE_DEPTH: number = -0.5;

    protected _data: AvatarVisualizationData;

    private _avatarImage: IAvatarImage;
    private _cachedAvatars: IAdvancedMap<string, IAvatarImage>;
    private _cachedAvatarEffects: IAdvancedMap<string, IAvatarImage>;
    private _shadow: IGraphicAsset;
    private _lastUpdate: number;
    private _disposed: boolean;

    private _figure: string;
    private _gender: string;
    private _direction: number;
    private _headDirection: number;
    private _posture: string;
    private _postureParameter: string;
    private _canStandUp: boolean;
    private _postureOffset: number;
    private _verticalOffset: number;
    private _angle: number;
    private _headAngle: number;
    private _angleCameraDirection: number;
    private _talk: boolean;
    private _expression: number;
    private _sleep: boolean;
    private _blink: boolean;
    private _gesture: number;
    private _sign: number;
    private _highlightEnabled: boolean;
    private _highlight: boolean;
    private _wiredVisibility: number;
    private _wiredClickThrough: boolean;
    private _wiredHighlight: WiredHighlightFilterCache;
    private _wiredHighlightSilhouette: WiredHighlightSilhouette;
    private _additionalSprites: IRoomObjectSprite[];
    private _variableFxPile: VariableFxPileSprite;
    private _dance: number;
    private _effect: number;
    private _carryObject: number;
    private _useObject: number;
    private _ownUser: boolean;
    private _habbiconTriggerSequence: number;
    private _habbiconSpinOffset: number;
    private _aura: string;
    private _auraFilters: Filter[];
    private _auraBaseFilters: Filter[];
    private _auraMergedFilters: Filter[];
    private _auraEffectFilter: AvatarGlitchFilter;

    private _isLaying: boolean;
    private _layInside: boolean;
    private _layXOffset: number;
    private _layYOffset: number;
    private _isAnimating: boolean;
    private _extraSpritesStartIndex: number;
    private _forcedAnimFrames: number;
    private _updatesUntilFrameUpdate: number;
    private _cosmeticModelUpdate: boolean = false;
    // updateObject reports every move of a visible avatar; this is only set when it turned.
    private _turned: boolean = false;
    // A redraw that was held back (off screen, or over the frame's budget) and is still owed.
    private _pendingRedraw: boolean = false;
    private _pendingStructuralRedraw: boolean = false;
    // The image shown before a zoom or effect change; its kept frames are released once the new
    // image is on screen.
    private _previousAvatarImage: IAvatarImage = null;

    private _isAvatarReady: boolean;
    private _needsUpdate: boolean;
    private _geometryUpdateCounter: number;
    private _additions: Map<number, IAvatarAddition>;
    private _figureBounds: Rectangle = null;
    private _figureBoundsKey: string = null;

    constructor()
    {
        super();

        this._data = null;

        this._avatarImage = null;
        this._cachedAvatars = new AdvancedMap();
        this._cachedAvatarEffects = new AdvancedMap();
        this._shadow = null;
        this._lastUpdate = -1000;
        this._disposed = false;

        this._figure = null;
        this._gender = null;
        this._direction = -1;
        this._headDirection = -1;
        this._posture = '';
        this._postureParameter = '';
        this._canStandUp = false;
        this._postureOffset = 0;
        this._verticalOffset = 0;
        this._angle = -1;
        this._headAngle = -1;
        this._angleCameraDirection = NaN;
        this._talk = false;
        this._expression = 0;
        this._sleep = false;
        this._blink = false;
        this._gesture = 0;
        this._sign = -1;
        this._highlightEnabled = false;
        this._highlight = false;
        this._wiredVisibility = 1;
        this._wiredClickThrough = false;
        this._wiredHighlight = new WiredHighlightFilterCache();
        this._wiredHighlightSilhouette = new WiredHighlightSilhouette();
        this._variableFxPile = new VariableFxPileSprite(true);
        this._additionalSprites = [ this._wiredHighlightSilhouette.sprite, this._variableFxPile.sprite ];
        this._dance = 0;
        this._effect = 0;
        this._carryObject = 0;
        this._useObject = 0;
        this._ownUser = false;
        this._habbiconTriggerSequence = 0;
        this._habbiconSpinOffset = 0;
        this._aura = '';
        this._auraFilters = null;
        this._auraBaseFilters = null;
        this._auraMergedFilters = null;
        this._auraEffectFilter = null;

        this._isLaying = false;
        this._layInside = false;
        this._isAnimating = false;
        this._extraSpritesStartIndex = AvatarVisualization.INITIAL_RESERVED_SPRITES;
        this._forcedAnimFrames = 0;
        this._updatesUntilFrameUpdate = 0;

        this._isAvatarReady = false;
        this._needsUpdate = false;
        this._geometryUpdateCounter = -1;
        this._additions = new Map();
    }

    public initialize(data: IObjectVisualizationData): boolean
    {
        if(!(data instanceof AvatarVisualizationData)) return false;

        this._data = data;

        this.createSprites(AvatarVisualization.INITIAL_RESERVED_SPRITES);

        super.initialize(data);

        return true;
    }

    public dispose(): void
    {
        if(this._disposed) return;

        super.dispose();

        if(this._avatarImage) this._avatarImage.dispose();

        this._previousAvatarImage = null;

        if(this._cachedAvatars)
        {
            for(const avatar of this._cachedAvatars.getValues()) avatar && avatar.dispose();
            this._cachedAvatars.reset();
        }

        if(this._cachedAvatarEffects)
        {
            for(const avatar of this._cachedAvatarEffects.getValues()) avatar && avatar.dispose();
            this._cachedAvatarEffects.reset();
        }

        if(this._additions)
        {
            for(const addition of this._additions.values()) addition?.dispose();

            this._additions.clear();
        }

        this.releaseAuraEffectFilter(false);

        this._wiredHighlightSilhouette.dispose();
        this._variableFxPile.dispose();

        this._shadow = null;
        this._disposed = true;
    }

    public update(geometry: IRoomGeometry, time: number, update: boolean, skipUpdate: boolean, visible: boolean = true): void
    {
        if(!this.object || !geometry || !this._data) return;

        this.updateVariableFxPile(geometry.scale);

        // A model change (a new posture) shows in the same frame as the new location. Animation advances on its own 41 ms clock.
        const animationTick = (time >= (this._lastUpdate + AvatarVisualization.UPDATE_TIME_INCREASER));

        if(!animationTick && (this.updateModelCounter === this.object.model?.updateCounter) && (geometry.scale === this._scale)) return;

        if(animationTick)
        {
            this._lastUpdate += AvatarVisualization.UPDATE_TIME_INCREASER;

            if((this._lastUpdate + AvatarVisualization.UPDATE_TIME_INCREASER) < time) this._lastUpdate = (time - AvatarVisualization.UPDATE_TIME_INCREASER);
        }

        const model = this.object.model;
        const scale = geometry.scale;
        const effect = this._effect;

        let didScaleUpdate = false;
        let didEffectUpdate = false;
        let otherUpdate = false;
        let objectUpdate = false;

        const updateModel = this.updateModel(model, scale);

        if((updateModel || (scale !== this._scale)) || !this._avatarImage)
        {
            if(scale !== this._scale)
            {
                didScaleUpdate = true;

                this.updateScale(scale);
            }

            if(effect !== this._effect) didEffectUpdate = true;

            if(didScaleUpdate || !this._avatarImage || didEffectUpdate)
            {
                if(this._avatarImage && !this._previousAvatarImage) this._previousAvatarImage = this._avatarImage;

                this._avatarImage = this.createAvatarImage(scale, this._effect);

                if(!this._avatarImage) return;

                otherUpdate = true;

                const sprite = this.getSprite(AvatarVisualization.AVATAR_LAYER_ID);

                if((sprite && this._avatarImage) && this._avatarImage.isPlaceholder())
                {
                    sprite.alpha = this.wiredAlpha(150);
                }

                else if(sprite)
                {
                    sprite.alpha = this.wiredAlpha(255);
                }
            }

            if(!this._avatarImage) return;

            if(didEffectUpdate && this._avatarImage.animationHasResetOnToggle) this._avatarImage.resetAnimationFrameCounter();

            this.updateShadow(scale);

            objectUpdate = this.updateObject(this.object, geometry, update, true);

            this.processActionsForAvatar(this._avatarImage);

            if(this._additions)
            {
                let index = this._extraSpritesStartIndex;

                for(const addition of this._additions.values())
                {
                    addition.update(this.getSprite(index++), scale);
                }
            }

            this._scale = scale;
        }
        else
        {
            objectUpdate = this.updateObject(this.object, geometry, update);
        }

        if(this._additions && animationTick)
        {
            let index = this._extraSpritesStartIndex;

            for(const addition of this._additions.values())
            {
                if(addition.animate(this.getSprite(index++))) this.updateSpriteCounter++;
            }
        }

        const update1 = (objectUpdate || updateModel || didScaleUpdate);
        const update2 = ((this._isAnimating || (this._forcedAnimFrames > 0)) && update && animationTick);
        const structural = (this._turned || didScaleUpdate || otherUpdate || (updateModel && !this._cosmeticModelUpdate));

        this._turned = false;

        if(update1) this._forcedAnimFrames = AvatarVisualization.ANIMATION_FRAME_UPDATE_INTERVAL;

        if(update1 || update2 || (this._pendingRedraw && visible))
        {
            if(animationTick)
            {
                this._forcedAnimFrames--;
                this._updatesUntilFrameUpdate--;
            }

            if(!((((this._updatesUntilFrameUpdate <= 0) || didScaleUpdate) || updateModel) || otherUpdate || this._pendingRedraw)) return;

            const avatarSprite = this.getSprite(AvatarVisualization.SPRITE_INDEX_AVATAR);

            // Nothing to show yet, or a new zoom level: always draw. Otherwise an avatar off screen
            // waits until it comes back, and mouth and eye frames wait for room in the frame's budget.
            if(avatarSprite?.texture && !didScaleUpdate)
            {
                const urgent = (structural || this._pendingStructuralRedraw);
                const cosmetic = (!urgent && (this._posture !== AvatarAction.POSTURE_WALK));

                if(!visible || (cosmetic && !AvatarCompositeBudget.allow(this.object.id)))
                {
                    this._pendingRedraw = true;
                    this._pendingStructuralRedraw = urgent;

                    return;
                }
            }

            this._pendingRedraw = false;
            this._pendingStructuralRedraw = false;
            this.updateSpriteCounter++;

            this._avatarImage.updateAnimationByFrames(1);

            this._updatesUntilFrameUpdate = AvatarVisualization.ANIMATION_FRAME_UPDATE_INTERVAL;

            let canvasOffsets = this._avatarImage.getCanvasOffsets();

            if(!canvasOffsets || (canvasOffsets.length < 3)) canvasOffsets = AvatarVisualization.DEFAULT_CANVAS_OFFSETS;

            const sprite = this.getSprite(AvatarVisualization.SPRITE_INDEX_AVATAR);
            if(sprite)
            {
                const highlightEnabled = ((this.object.model.getValue<number>(RoomObjectVariable.FIGURE_HIGHLIGHT_ENABLE) === 1) && (this.object.model.getValue<number>(RoomObjectVariable.FIGURE_HIGHLIGHT) === 1));

                const startedAt = performance.now();
                const avatarImage = this._avatarImage.processAsTexture(AvatarSetType.FULL, highlightEnabled, true);

                AvatarCompositeBudget.record(performance.now() - startedAt);

                if(!this._isAnimating && this._avatarImage.isAnimating()) this._isAnimating = true;

                if(avatarImage)
                {
                    sprite.texture = avatarImage;

                    if(this._previousAvatarImage)
                    {
                        if(this._previousAvatarImage !== this._avatarImage) this._previousAvatarImage.releaseCachedFrames();

                        this._previousAvatarImage = null;
                    }
                    if(highlightEnabled)
                    {
                        // sprite.filters  = [
                        //     new GlowFilter({
                        //         color: 0xFFFFFF,
                        //         distance: 6
                        //     })
                        // ];
                    }
                }

                if(sprite.texture)
                {
                    this.applyWiredEffects(sprite, this._avatarImage.isPlaceholder());

                    sprite.offsetX = ((((-1 * scale) / 2) + canvasOffsets[0]) - ((sprite.texture.width - scale) / 2));
                    sprite.offsetY = (((-(sprite.texture.height) + (scale / 4)) + canvasOffsets[1]) + this._postureOffset);

                    if(this._isLaying)
                    {
                        sprite.offsetX += (this._layXOffset - this._layYOffset);
                        sprite.offsetY += Math.floor((this._layXOffset + this._layYOffset) / 2);
                    }
                }

                if(this._isLaying)
                {
                    sprite.relativeDepth = this._layInside
                        ? AvatarVisualization.AVATAR_SPRITE_LAYING_INSIDE_DEPTH
                        : (AvatarVisualization.AVATAR_SPRITE_LAYING_DEPTH + canvasOffsets[2]);
                }
                else
                {
                    sprite.relativeDepth = (AvatarVisualization.AVATAR_SPRITE_DEFAULT_DEPTH + canvasOffsets[2]);
                }

                if(this._ownUser)
                {
                    sprite.relativeDepth -= AvatarVisualization.AVATAR_OWN_DEPTH_ADJUST;
                    sprite.spriteType = RoomObjectSpriteType.AVATAR_OWN;
                }
                else
                {
                    sprite.spriteType = RoomObjectSpriteType.AVATAR;
                }
            }

            const typingBubble = this.getAddition(AvatarVisualization.TYPING_BUBBLE_ID) as TypingBubbleAddition;

            if(typingBubble)
            {
                if(!this._isLaying)
                {
                    typingBubble.relativeDepth = ((AvatarVisualization.AVATAR_SPRITE_DEFAULT_DEPTH - 0.01) + canvasOffsets[2]);
                }
                else
                {
                    typingBubble.relativeDepth = ((AvatarVisualization.AVATAR_SPRITE_LAYING_DEPTH - 0.01) + canvasOffsets[2]);
                }
            }

            this._isAnimating = this._avatarImage.isAnimating();

            let spriteIndex = AvatarVisualization.INITIAL_RESERVED_SPRITES;
            const direction = this._avatarImage.getDirection();

            for(const spriteData of this._avatarImage.getSprites())
            {
                if(spriteData.id === AvatarVisualization.AVATAR)
                {
                    const sprite = this.getSprite(AvatarVisualization.SPRITE_INDEX_AVATAR);

                    if(sprite)
                    {
                        const layerData = this._avatarImage.getLayerData(spriteData);

                        let offsetX = spriteData.getDirectionOffsetX(direction);
                        let offsetY = spriteData.getDirectionOffsetY(direction);

                        if(layerData)
                        {
                            offsetX += layerData.dx;
                            offsetY += layerData.dy;
                        }

                        if(scale < 48)
                        {
                            offsetX /= 2;
                            offsetY /= 2;
                        }

                        if(!this._canStandUp)
                        {
                            sprite.offsetX += offsetX;
                            sprite.offsetY += offsetY;
                        }
                    }
                }
                else
                {
                    const sprite = this.getSprite(spriteIndex++);

                    if(sprite)
                    {
                        sprite.alphaTolerance = AlphaTolerance.MATCH_NOTHING;
                        sprite.alpha = this.wiredAlpha(255);
                        sprite.visible = true;

                        const layerData = this._avatarImage.getLayerData(spriteData);

                        let frameNumber = 0;
                        let offsetX = spriteData.getDirectionOffsetX(direction);
                        let offsetY = spriteData.getDirectionOffsetY(direction);
                        const offsetZ = spriteData.getDirectionOffsetZ(direction);
                        let dd = 0;

                        if(spriteData.hasDirections) dd = direction;

                        if(layerData)
                        {
                            frameNumber = layerData.animationFrame;
                            offsetX += layerData.dx;
                            offsetY += layerData.dy;
                            dd += layerData.dd;
                        }

                        if(scale < 48)
                        {
                            offsetX /= 2;
                            offsetY /= 2;
                        }

                        if(dd < 0) dd += 8;
                        else
                        {
                            if(dd > 7) dd -= 8;
                        }

                        const assetSuffix = ((((('_' + spriteData.member) + '_') + dd) + '_') + frameNumber);

                        // AIR asks the avatar image, which follows the effect's aliases (Hoverboard draws directions 4-7 from 0-3).
                        let asset = GetAvatarRenderManager().getAssetByName(this._avatarImage.getScale() + assetSuffix);
                        let resampled = false;

                        // AIR: a small avatar whose effect has no sh_ art draws the h_ art resampled to half size.
                        if(!asset && (this._avatarImage.getScale() === AvatarScaleType.SMALL))
                        {
                            asset = GetAvatarRenderManager().getAssetByName(AvatarScaleType.LARGE + assetSuffix);
                            resampled = true;
                        }

                        if(!asset)
                        {
                            // AIR: an effect sprite without art for this frame is cleared, not left showing the previous effect.
                            sprite.texture = Texture.EMPTY;
                            sprite.visible = false;

                            continue;
                        }

                        const texture = resampled ? AvatarVisualization.HALF_SIZE_EFFECT_TEXTURES.getTexture((AvatarScaleType.LARGE + assetSuffix), asset.texture) : asset.texture;

                        if(!texture)
                        {
                            // The half-size art is resampled off the render path; redraw until it is ready.
                            this._forcedAnimFrames = AvatarVisualization.ANIMATION_FRAME_UPDATE_INTERVAL;

                            continue;
                        }

                        sprite.texture = texture;
                        sprite.offsetX = (((resampled ? (asset.offsetX / 2) : asset.offsetX) - (scale / 2)) + offsetX);
                        sprite.offsetY = ((resampled ? (asset.offsetY / 2) : asset.offsetY) + offsetY);
                        sprite.flipH = asset.flipH;

                        if(spriteData.hasStaticY)
                        {
                            sprite.offsetY += ((this._verticalOffset * scale) / (2 * AvatarVisualization.BASE_Y_SCALE));
                        }
                        else
                        {
                            sprite.offsetY += this._postureOffset;
                        }

                        if(this._isLaying)
                        {
                            sprite.relativeDepth = (AvatarVisualization.AVATAR_SPRITE_LAYING_DEPTH - ((0.001 * this.totalSprites) * offsetZ));
                        }
                        else
                        {
                            sprite.relativeDepth = (AvatarVisualization.AVATAR_SPRITE_DEFAULT_DEPTH - ((0.001 * this.totalSprites) * offsetZ));
                        }

                        if(spriteData.ink === 33) sprite.blendMode = 'add';
                        else sprite.blendMode = 'normal';
                    }
                }
            }

            this.updateWiredHighlightSprites();
        }
    }

    protected get firstSpriteTopCrop(): number
    {
        return this._avatarImage?.topCrop ?? 0;
    }

    public get additionalSprites(): IRoomObjectSprite[]
    {
        return this._additionalSprites;
    }

    public get updatesEveryFrame(): boolean
    {
        return true;
    }

    private createAvatarImage(scale: number, effectId: number): IAvatarImage
    {
        let cachedImage: IAvatarImage = null;
        let imageName = 'avatarImage' + scale.toString();

        if(!effectId)
        {
            cachedImage = this._cachedAvatars.getValue(imageName);
        }
        else
        {
            imageName += '-' + effectId;

            cachedImage = this._cachedAvatarEffects.getValue(imageName);
        }

        if(!cachedImage)
        {
            cachedImage = this._data.createAvatarImage(this._figure, scale, this._gender, this, this);

            if(cachedImage)
            {
                if(!effectId)
                {
                    this._cachedAvatars.add(imageName, cachedImage);
                }

                else
                {
                    if(this._cachedAvatarEffects.length >= AvatarVisualization.MAX_EFFECT_CACHE)
                    {
                        for(let i = 0; i < this._cachedAvatarEffects.length; i++)
                        {
                            const key = this._cachedAvatarEffects.getKey(i);
                            const candidate = this._cachedAvatarEffects.getValue(key);

                            if(candidate === this._avatarImage) continue;

                            this._cachedAvatarEffects.remove(key);

                            if(candidate) candidate.dispose();

                            break;
                        }
                    }

                    this._cachedAvatarEffects.add(imageName, cachedImage);
                }
            }
        }

        return cachedImage;
    }

    protected updateObject(object: IRoomObject, geometry: IRoomGeometry, update: boolean, force: boolean = false): boolean
    {
        if((!force && (this.updateObjectCounter === object.updateCounter)) && (this._geometryUpdateCounter === geometry.updateId)) return false;

        let direction = (object.getDirection().x - geometry.direction.x);
        let headDirection = (this._headDirection - geometry.direction.x);

        this._angleCameraDirection = geometry.direction.x;

        if(this._posture === 'float') headDirection = direction;

        direction = (((direction % 360) + 360) % 360);
        headDirection = (((headDirection % 360) + 360) % 360);

        if((this._posture === 'sit') && this._canStandUp)
        {
            direction -= ((direction % 90) - 45);
            headDirection -= ((headDirection % 90) - 45);
        }

        if(this._habbiconSpinOffset !== 0)
        {
            direction = this.normalizeDirectionAngle(direction + this._habbiconSpinOffset);
            headDirection = this.normalizeDirectionAngle(headDirection + this._habbiconSpinOffset);
        }

        if((direction !== this._angle) || force)
        {
            update = true;

            if(direction !== this._angle) this._turned = true;

            this._angle = direction;

            direction = (direction - (135 - 22.5));
            direction = ((direction + 360) % 360);

            this._avatarImage.setDirectionAngle(AvatarSetType.FULL, direction);
        }

        if((headDirection !== this._headAngle) || force)
        {
            update = true;

            if(headDirection !== this._headAngle) this._turned = true;

            this._headAngle = headDirection;

            if(this._headAngle !== this._angle)
            {
                headDirection = (headDirection - (135 - 22.5));
                headDirection = ((headDirection + 360) % 360);

                this._avatarImage.setDirectionAngle(AvatarSetType.HEAD, headDirection);
            }
        }

        this._geometryUpdateCounter = geometry.updateId;

        this.updateObjectCounter = this.object.updateCounter;

        return update;
    }

    protected updateModel(model: IRoomObjectModel, scale: number): boolean
    {
        if(!model) return false;

        if(this.updateModelCounter === model.updateCounter) return false;

        let needsUpdate = false;

        const talk = (model.getValue<number>(RoomObjectVariable.FIGURE_TALK) > 0);

        // Mouth and eye frames alone are cosmetic: AvatarCompositeBudget may hold them back.
        let cosmeticUpdate = false;

        if(talk !== this._talk)
        {
            this._talk = talk;

            cosmeticUpdate = true;
        }

        const expression = model.getValue<number>(RoomObjectVariable.FIGURE_EXPRESSION);

        if(expression !== this._expression)
        {
            this._expression = expression;

            needsUpdate = true;
        }

        const sleep = (model.getValue<number>(RoomObjectVariable.FIGURE_SLEEP) > 0);

        if(sleep !== this._sleep)
        {
            this._sleep = sleep;

            needsUpdate = true;
        }

        const blink = (model.getValue<number>(RoomObjectVariable.FIGURE_BLINK) > 0);

        if(blink !== this._blink)
        {
            this._blink = blink;

            cosmeticUpdate = true;
        }

        const gesture = (model.getValue<number>(RoomObjectVariable.FIGURE_GESTURE) || 0);

        if(gesture !== this._gesture)
        {
            this._gesture = gesture;

            needsUpdate = true;
        }

        const posture = model.getValue<string>(RoomObjectVariable.FIGURE_POSTURE);

        if(posture !== this._posture)
        {
            this._posture = posture;

            needsUpdate = true;
        }

        const postureParameter = model.getValue<string>(RoomObjectVariable.FIGURE_POSTURE_PARAMETER);

        if(postureParameter !== this._postureParameter)
        {
            this._postureParameter = postureParameter;

            // While walking the parameter is the next tile, new on every step; the picture is the same.
            if(posture === AvatarAction.POSTURE_WALK) cosmeticUpdate = true;
            else needsUpdate = true;
        }

        const canStandUp = model.getValue<boolean>(RoomObjectVariable.FIGURE_CAN_STAND_UP);

        if(canStandUp !== this._canStandUp)
        {
            this._canStandUp = canStandUp;

            needsUpdate = true;
        }

        const verticalOffset = (model.getValue<number>(RoomObjectVariable.FIGURE_VERTICAL_OFFSET) * AvatarVisualization.BASE_Y_SCALE);

        if(verticalOffset !== this._verticalOffset)
        {
            this._verticalOffset = verticalOffset;

            needsUpdate = true;
        }

        const dance = (model.getValue<number>(RoomObjectVariable.FIGURE_DANCE) || 0);

        if(dance !== this._dance)
        {
            this._dance = dance;

            needsUpdate = true;
        }

        let effect = (model.getValue<number>(RoomObjectVariable.FIGURE_EFFECT) || 0);

        // A variable fx pile takes the place of a badge effect above the head.
        if(this._variableFxPile.active && IsAvatarBadgeEffect(effect)) effect = 0;

        if(effect !== this._effect)
        {
            this._effect = effect;

            needsUpdate = true;
        }

        const carryObject = (model.getValue<number>(RoomObjectVariable.FIGURE_CARRY_OBJECT) || 0);

        if(carryObject !== this._carryObject)
        {
            this._carryObject = carryObject;

            needsUpdate = true;
        }

        const useObject = (model.getValue<number>(RoomObjectVariable.FIGURE_USE_OBJECT) || 0);

        if(useObject !== this._useObject)
        {
            this._useObject = useObject;

            needsUpdate = true;
        }

        const headDirection = model.getValue<number>(RoomObjectVariable.HEAD_DIRECTION);

        if(headDirection !== this._headDirection)
        {
            this._headDirection = headDirection;

            needsUpdate = true;
        }

        if((this._carryObject > 0) && (useObject > 0))
        {
            if(this._useObject !== this._carryObject)
            {
                this._useObject = this._carryObject;

                needsUpdate = true;
            }
        }
        else
        {
            if(this._useObject !== 0)
            {
                this._useObject = 0;

                needsUpdate = true;
            }
        }

        let idleAddition = this.getAddition(AvatarVisualization.FLOATING_IDLE_Z_ID);

        if(this._sleep)
        {
            if(!idleAddition) idleAddition = this.addAddition(new FloatingIdleZAddition(AvatarVisualization.FLOATING_IDLE_Z_ID, this));

            needsUpdate = true;
        }
        else
        {
            if(idleAddition) this.removeAddition(AvatarVisualization.FLOATING_IDLE_Z_ID);
        }

        const isMuted = (model.getValue<number>(RoomObjectVariable.FIGURE_IS_MUTED) > 0);

        let mutedAddition = this.getAddition(AvatarVisualization.MUTED_BUBBLE_ID);

        if(isMuted)
        {
            if(!mutedAddition) mutedAddition = this.addAddition(new MutedBubbleAddition(AvatarVisualization.MUTED_BUBBLE_ID, this));

            needsUpdate = true;
        }
        else
        {
            if(mutedAddition)
            {
                this.removeAddition(AvatarVisualization.MUTED_BUBBLE_ID);

                needsUpdate = true;
            }

            const isTyping = (model.getValue<number>(RoomObjectVariable.FIGURE_IS_TYPING) > 0);

            let typingAddition = this.getAddition(AvatarVisualization.TYPING_BUBBLE_ID);

            if(isTyping)
            {
                if(!typingAddition) typingAddition = this.addAddition(new TypingBubbleAddition(AvatarVisualization.TYPING_BUBBLE_ID, this));

                needsUpdate = true;
            }
            else
            {
                if(typingAddition)
                {
                    this.removeAddition(AvatarVisualization.TYPING_BUBBLE_ID);

                    needsUpdate = true;
                }
            }
        }

        const guideStatusValue = (model.getValue<number>(RoomObjectVariable.FIGURE_GUIDE_STATUS) || 0);

        if(guideStatusValue !== AvatarGuideStatus.NONE)
        {
            this.removeAddition(AvatarVisualization.GUIDE_BUBBLE_ID);
            this.addAddition(new GuideStatusBubbleAddition(AvatarVisualization.GUIDE_BUBBLE_ID, this, guideStatusValue));

            needsUpdate = true;
        }
        else
        {
            if(this.getAddition(AvatarVisualization.GUIDE_BUBBLE_ID))
            {
                this.removeAddition(AvatarVisualization.GUIDE_BUBBLE_ID);

                needsUpdate = true;
            }
        }

        const isPlayingGame = (model.getValue<number>(RoomObjectVariable.FIGURE_IS_PLAYING_GAME) > 0);

        let gameClickAddition = this.getAddition(AvatarVisualization.GAME_CLICK_TARGET_ID);

        if(isPlayingGame)
        {
            if(!gameClickAddition) gameClickAddition = this.addAddition(new GameClickTargetAddition(AvatarVisualization.GAME_CLICK_TARGET_ID));

            needsUpdate = true;
        }
        else
        {
            if(gameClickAddition) this.removeAddition(AvatarVisualization.GAME_CLICK_TARGET_ID);
        }

        const numberValue = model.getValue<number>(RoomObjectVariable.FIGURE_NUMBER_VALUE);

        let numberAddition = this.getAddition(AvatarVisualization.NUMBER_BUBBLE_ID);

        if(numberValue > 0)
        {
            if(!numberAddition) numberAddition = this.addAddition(new NumberBubbleAddition(AvatarVisualization.NUMBER_BUBBLE_ID, numberValue, this));

            needsUpdate = true;
        }
        else
        {
            if(numberAddition) this.removeAddition(AvatarVisualization.NUMBER_BUBBLE_ID);
        }

        const habbiconId = (model.getValue<number>(RoomObjectVariable.FIGURE_HABBICON) || 0);
        const habbiconTriggerSequence = (model.getValue<number>(RoomObjectVariable.FIGURE_HABBICON_TRIGGER_SEQUENCE) || 0);
        const habbiconAddition = this.getAddition(AvatarVisualization.HABBICON_BUBBLE_ID) as HabbiconBubbleAddition;
        const habbiconSpinOffset = (model.getValue<number>(RoomObjectVariable.FIGURE_HABBICON_SPIN_OFFSET) || 0);

        if(habbiconId > 0)
        {
            if(!habbiconAddition || (habbiconAddition.habbiconId !== habbiconId) || (habbiconTriggerSequence !== this._habbiconTriggerSequence))
            {
                this.removeAddition(AvatarVisualization.HABBICON_BUBBLE_ID);
                this.addAddition(new HabbiconBubbleAddition(AvatarVisualization.HABBICON_BUBBLE_ID, habbiconId, habbiconTriggerSequence, this));

                this._habbiconTriggerSequence = habbiconTriggerSequence;
                needsUpdate = true;
            }
        }
        else
        {
            if(habbiconAddition)
            {
                this.removeAddition(AvatarVisualization.HABBICON_BUBBLE_ID);
                needsUpdate = true;
            }
        }

        if(habbiconSpinOffset !== this._habbiconSpinOffset)
        {
            this._habbiconSpinOffset = habbiconSpinOffset;
            needsUpdate = true;
        }

        let expressionAddition = this.getAddition(AvatarVisualization.EXPRESSION_ID);

        if(this._expression > 0)
        {
            if(!expressionAddition)
            {
                expressionAddition = ExpressionAdditionFactory.getExpressionAddition(AvatarVisualization.EXPRESSION_ID, this._expression, this);

                if(expressionAddition) this.addAddition(expressionAddition);
            }
        }
        else
        {
            if(expressionAddition) this.removeAddition(AvatarVisualization.EXPRESSION_ID);
        }

        this.updateScale(scale);

        const gender = model.getValue<string>(RoomObjectVariable.GENDER);

        if(gender !== this._gender)
        {
            this._gender = gender;

            needsUpdate = true;
        }

        if(this.updateFigure(model.getValue<string>(RoomObjectVariable.FIGURE))) needsUpdate = true;

        let sign = model.getValue<number>(RoomObjectVariable.FIGURE_SIGN);

        if(sign === null) sign = -1;

        if(this._sign !== sign)
        {
            this._sign = sign;

            needsUpdate = true;
        }

        const highlightEnabled = (model.getValue<number>(RoomObjectVariable.FIGURE_HIGHLIGHT_ENABLE) > 0);

        if(highlightEnabled !== this._highlightEnabled)
        {
            this._highlightEnabled = highlightEnabled;

            needsUpdate = true;
        }

        if(this._highlightEnabled)
        {
            const highlight = (model.getValue<number>(RoomObjectVariable.FIGURE_HIGHLIGHT) > 0);

            if(highlight !== this._highlight)
            {
                this._highlight = highlight;

                needsUpdate = true;
            }
        }

        const wiredTransparency = model.getValue<number>(RoomObjectVariable.FURNITURE_WIRED_TRANSPARENCY);
        const wiredVisibility = isNaN(wiredTransparency) ? 1 : (1 - (Math.max(0, Math.min(100, wiredTransparency)) / 100));
        const wiredClickThrough = (model.getValue<number>(RoomObjectVariable.FURNITURE_WIRED_CLICK_THROUGH) > 0);

        if((wiredVisibility !== this._wiredVisibility) || (wiredClickThrough !== this._wiredClickThrough))
        {
            this._wiredVisibility = wiredVisibility;
            this._wiredClickThrough = wiredClickThrough;

            needsUpdate = true;
        }

        const highlightType = model.getValue<number>(RoomObjectVariable.FURNITURE_WIRED_HIGHLIGHT_TYPE);
        const highlightStrength = model.getValue<number>(RoomObjectVariable.FURNITURE_WIRED_HIGHLIGHT_STRENGTH);
        const highlightColor = model.getValue<number>(RoomObjectVariable.FURNITURE_WIRED_HIGHLIGHT_COLOR);

        if(this._wiredHighlight.update(isNaN(highlightType) ? 0 : highlightType, highlightStrength, isNaN(highlightColor) ? 0xFFFFFF : highlightColor)) needsUpdate = true;

        const ownUser = (model.getValue<number>(RoomObjectVariable.OWN_USER) > 0);

        if(ownUser !== this._ownUser)
        {
            this._ownUser = ownUser;

            needsUpdate = true;
        }

        const aura = (model.getValue<string>(RoomObjectVariable.FIGURE_AURA) || '');

        if(aura !== this._aura)
        {
            this._aura = aura;
            this.releaseAuraEffectFilter(true);

            if(AnimatedAuraFrames.usesFilter(aura)) this._auraEffectFilter = new AvatarGlitchFilter(Math.abs(this.object ? this.object.id : 0));

            this._auraFilters = (this._auraEffectFilter ? [ this._auraEffectFilter ] : AvatarAuraFilter.getFilters(aura));
            this._auraBaseFilters = null;
            this._auraMergedFilters = null;

            this.updateAuraAdditions(aura);

            needsUpdate = true;
        }

        this.updateModelCounter = model.updateCounter;
        this._cosmeticModelUpdate = (cosmeticUpdate && !needsUpdate);

        return (needsUpdate || cosmeticUpdate);
    }

    private wiredAlpha(base: number): number
    {
        return base * this._wiredVisibility;
    }

    private applyWiredEffects(sprite: IRoomObjectSprite, placeholder: boolean): void
    {
        sprite.alpha = this.wiredAlpha(placeholder ? 150 : 255);
        sprite.alphaTolerance = this._wiredClickThrough ? AlphaTolerance.MATCH_NOTHING : AlphaTolerance.MATCH_OPAQUE_PIXELS;
    }

    // Body and effect sprites, not the shadow or additions (AIR AvatarVisualization L1584-1614).
    private updateWiredHighlightSprites(): void
    {
        const composite = usesWiredHighlightCompositeSilhouette(this._wiredHighlight.type);
        const filters = this._wiredHighlight.filters;
        const sources: IRoomObjectSprite[] = [];

        for(let index = 0; index < this._extraSpritesStartIndex; index++)
        {
            if(index === AvatarVisualization.SHADOW_LAYER_ID) continue;

            const sprite = this.getSprite(index);

            if(!sprite) continue;

            const highlightFilters = ((composite || (sprite.blendMode === 'add')) ? null : filters);
            const spriteFilters = (index === AvatarVisualization.SPRITE_INDEX_AVATAR) ? this.withAuraFilters(highlightFilters) : highlightFilters;

            if((sprite.filters || null) !== spriteFilters) sprite.filters = spriteFilters;

            if(sprite.visible && sprite.texture && !sprite.texture.destroyed && sprite.texture.source && (sprite.alpha > 0) && (sprite.blendMode !== 'add')) sources.push(sprite);
        }

        if(!composite)
        {
            this._wiredHighlightSilhouette.clear(true);

            return;
        }

        const body = this.getSprite(AvatarVisualization.SPRITE_INDEX_AVATAR);

        this._wiredHighlightSilhouette.update(sources, filters, (body ? body.alpha : 0), this.object.type, this._direction, true);
    }

    protected setDirection(direction: number): void
    {
        if(this._direction === direction) return;

        this._direction = direction;

        this._needsUpdate = true;
    }

    private updateScale(scale: number): void
    {
        if(scale < 48) this._blink = false;

        if((this._posture === 'sit') || (this._posture === 'lay'))
        {
            this._postureOffset = scale / 2;
        }
        else
        {
            this._postureOffset = 0;
        }

        this._layInside = false;
        this._isLaying = false;
        this._layXOffset = 0;
        this._layYOffset = 0;

        if(this._posture === 'lay')
        {
            this._isLaying = true;

            const parts = this._postureParameter ? this._postureParameter.split(';') : [];
            const height = parts.length > 0 ? parseFloat(parts[0]) : 0;

            if(height < 0) this._layInside = true;

            if(parts.length >= 3)
            {
                this._layXOffset = parseFloat(parts[1]) || 0;
                this._layYOffset = parseFloat(parts[2]) || 0;
            }
        }
    }

    private processActionsForAvatar(avatar: IAvatarImage): void
    {
        if(!avatar) return;

        avatar.initActionAppends();

        avatar.appendAction(AvatarAction.POSTURE, this._posture, this._postureParameter);

        if(this._gesture > 0) this._avatarImage.appendAction(AvatarAction.GESTURE, AvatarAction.getGesture(this._gesture));

        if(this._dance > 0) this._avatarImage.appendAction(AvatarAction.DANCE, this._dance);

        if(this._sign > -1) this._avatarImage.appendAction(AvatarAction.SIGN, this._sign);

        if(this._carryObject > 0) this._avatarImage.appendAction(AvatarAction.CARRY_OBJECT, this._carryObject);

        if(this._useObject > 0) this._avatarImage.appendAction(AvatarAction.USE_OBJECT, this._useObject);

        if(this._talk) this._avatarImage.appendAction(AvatarAction.TALK);

        if(this._sleep || this._blink) this._avatarImage.appendAction(AvatarAction.SLEEP);

        if(this._expression > 0)
        {
            const expression = AvatarAction.getExpression(this._expression);

            if(expression !== '')
            {
                switch(expression)
                {
                    case AvatarAction.DANCE:
                        this._avatarImage.appendAction(AvatarAction.DANCE, 2);
                        break;
                    case AvatarAction.EXPRESSION_67:
                        this._avatarImage.appendAction(AvatarAction.DANCE, 'sixseven');
                        break;
                    default:
                        this._avatarImage.appendAction(expression);
                        break;
                }
            }
        }

        if(this._effect > 0) this._avatarImage.appendAction(AvatarAction.EFFECT, this._effect);

        avatar.endActionAppends();

        this._isAnimating = avatar.isAnimating();

        let spriteCount = AvatarVisualization.INITIAL_RESERVED_SPRITES;

        for(const sprite of this._avatarImage.getSprites())
        {
            if(sprite.id !== AvatarVisualization.AVATAR) spriteCount++;
        }

        if(spriteCount !== this.totalSprites) this.createSprites(spriteCount);

        this._extraSpritesStartIndex = spriteCount;

        if(this._additions)
        {
            for(const addition of this._additions.values()) this.createSprite();
        }
    }

    private updateFigure(figure: string): boolean
    {
        if(this._figure === figure) return false;

        this._figure = figure;

        this.clearAvatar();

        return true;
    }

    public resetFigure(figure: string): void
    {
        this.clearAvatar();
    }

    public resetEffect(effect: number): void
    {
        this.clearAvatar();
    }

    private clearAvatar(): void
    {
        const sprite = this.getSprite(AvatarVisualization.AVATAR_LAYER_ID);

        if(sprite)
        {
            sprite.texture = Texture.EMPTY;
            sprite.alpha = 255;
        }


        for(const avatar of this._cachedAvatars.getValues()) avatar && avatar.dispose();

        for(const avatar of this._cachedAvatarEffects.getValues()) avatar && avatar.dispose();

        this._cachedAvatars.reset();
        this._cachedAvatarEffects.reset();

        this._avatarImage = null;
        this._figureBounds = null;
    }

    private getAddition(id: number): IAvatarAddition
    {
        if(!this._additions) return null;

        const existing = this._additions.get(id);

        if(!existing) return null;

        return existing;
    }

    private addAddition(addition: IAvatarAddition): IAvatarAddition
    {
        const existing = this.getAddition(addition.id);

        if(existing) return;

        this._additions.set(addition.id, addition);

        return addition;
    }

    private removeAddition(id: number): void
    {
        const addition = this.getAddition(id);

        if(!addition) return;

        this._additions.delete(addition.id);

        addition.dispose();
    }

    private updateAuraAdditions(aura: string): void
    {
        this.removeAddition(AvatarVisualization.AURA_FLOOR_ID);
        this.removeAddition(AvatarVisualization.AURA_BACK_ID);
        this.removeAddition(AvatarVisualization.AURA_FRONT_ID);
        this.removeAddition(AvatarVisualization.AURA_FILTER_ID);

        if(!AnimatedAuraFrames.isAnimatedAura(aura)) return;

        const layers = AnimatedAuraFrames.layersOf(aura);

        if(layers.indexOf(AnimatedAuraFrames.LAYER_FLOOR) >= 0) this.addAddition(new AnimatedAuraAddition(AvatarVisualization.AURA_FLOOR_ID, this, aura, AnimatedAuraFrames.LAYER_FLOOR));
        if(layers.indexOf(AnimatedAuraFrames.LAYER_BACK) >= 0) this.addAddition(new AnimatedAuraAddition(AvatarVisualization.AURA_BACK_ID, this, aura, AnimatedAuraFrames.LAYER_BACK));
        if(layers.indexOf(AnimatedAuraFrames.LAYER_FRONT) >= 0) this.addAddition(new AnimatedAuraAddition(AvatarVisualization.AURA_FRONT_ID, this, aura, AnimatedAuraFrames.LAYER_FRONT));
        if(this._auraEffectFilter) this.addAddition(new AuraFilterAddition(AvatarVisualization.AURA_FILTER_ID, this._auraEffectFilter));
    }

    private releaseAuraEffectFilter(clearSprites: boolean): void
    {
        if(!this._auraEffectFilter) return;

        const filter = this._auraEffectFilter;

        this._auraEffectFilter = null;
        this._auraFilters = null;
        this._auraBaseFilters = null;
        this._auraMergedFilters = null;

        if(clearSprites)
        {
            for(let index = 0; index < this._extraSpritesStartIndex; index++)
            {
                const sprite = this.getSprite(index);

                if(sprite && sprite.filters && (sprite.filters.indexOf(filter) >= 0)) sprite.filters = null;
            }
        }

        setTimeout(() => filter.destroy(), AvatarVisualization.AURA_FILTER_RELEASE_DELAY);
    }

    private withAuraFilters(filters: Filter[]): Filter[]
    {
        if(!this._auraFilters) return filters;

        if(!filters) return this._auraFilters;

        if((this._auraBaseFilters !== filters) || !this._auraMergedFilters)
        {
            this._auraBaseFilters = filters;
            this._auraMergedFilters = [ ...this._auraFilters, ...filters ];
        }

        return this._auraMergedFilters;
    }

    private updateShadow(scale: number): void
    {
        this._shadow = null;

        const sprite = this.getSprite(AvatarVisualization.SHADOW_LAYER_ID);

        if(!sprite) return;

        let hasShadow = (((this._posture === 'mv') || (this._posture === 'std')) || ((this._posture === 'sit') && this._canStandUp));

        if((this._effect === AvatarVisualization.SNOWBOARDING_EFFECT) || (this._effect === AvatarVisualization.FREEZE_EFFECT)) hasShadow = false;

        if(hasShadow)
        {
            sprite.visible = true;

            if(!this._shadow || (scale !== this._scale))
            {
                let offsetX = 0;
                let offsetY = 0;

                if(scale < 48)
                {
                    sprite.libraryAssetName = 'sh_std_sd_1_0_0';

                    this._shadow = GetAssetManager().getAsset(sprite.libraryAssetName);

                    offsetX = -8;
                    offsetY = ((this._canStandUp) ? 6 : -3);
                }
                else
                {
                    sprite.libraryAssetName = 'h_std_sd_1_0_0';

                    this._shadow = GetAssetManager().getAsset(sprite.libraryAssetName);

                    offsetX = -17;
                    offsetY = ((this._canStandUp) ? 10 : -7);
                }

                if(this._shadow)
                {
                    sprite.texture = this._shadow.texture;
                    sprite.offsetX = offsetX;
                    sprite.offsetY = offsetY;
                    sprite.alpha = this.wiredAlpha(50);
                    sprite.relativeDepth = 1;
                }
                else
                {
                    sprite.visible = false;
                }
            }
        }
        else
        {
            this._shadow = null;

            sprite.visible = false;
        }
    }

    public get direction(): number
    {
        return this._direction;
    }

    public setVariableFxPile(pile: IRoomObjectVariableFxPile | null): void
    {
        const wasActive = this._variableFxPile.active;

        this._variableFxPile.setPile(pile);

        // Read the effect again, as a shown pile hides a badge effect.
        if(this._variableFxPile.active !== wasActive) this.updateModelCounter = -1;
    }

    // The pile's bottom sits above the head; a sitting or lying avatar lowers it (AIR StackedAdditions.resolveStackBottomY).
    private updateVariableFxPile(scale: number): void
    {
        const small = (scale < 48);
        const size = (small ? 32 : 64);
        let bottom = (small ? AvatarVisualization.VARIABLE_FX_STACK_BOTTOM_SMALL : AvatarVisualization.VARIABLE_FX_STACK_BOTTOM_LARGE);

        if(this._posture === AvatarAction.POSTURE_SIT) bottom += (size / 2);
        else if(this._posture === AvatarAction.POSTURE_LAY) bottom += size;

        if(this._variableFxPile.update(0, bottom, this._wiredClickThrough)) this.updateSpriteCounter++;
    }

    /** How far above the stack bottom the next addition goes: over the variable fx pile and a 4 px gap, or 0 without a pile. */
    public get variableFxStackTop(): number
    {
        const height = this._variableFxPile.height;

        return ((height > 0) ? -(height + VariableFxPileSprite.STACK_GAP) : 0);
    }

    public get posture(): string
    {
        return this._posture;
    }

    public get canStandUp(): boolean
    {
        return this._canStandUp;
    }

    /** The visible pixels of the plain figure (posture only: no effect, item, sign or shadow), placed like the avatar sprite. */
    public get figureBounds(): Rectangle
    {
        const key = `${ this._figure }|${ this._gender }|${ this._scale }|${ this._angle }|${ this._headAngle }|${ this._posture }|${ this._postureParameter }`;

        if(!this._figureBounds || (this._figureBoundsKey !== key))
        {
            this._figureBounds = this.readFigureBounds();
            this._figureBoundsKey = key;
        }

        return this._figureBounds.clone();
    }

    private readFigureBounds(): Rectangle
    {
        if(!this._figure || !this._scale || !this._data) return new Rectangle();

        // Disposed right away: a second live image of the same figure makes the main image leave the atlas.
        const avatar = this._data.createAvatarImage(this._figure, this._scale, this._gender);

        if(!avatar) return new Rectangle();

        try
        {
            avatar.setDirectionAngle(AvatarSetType.FULL, (((this._angle - 112.5) + 360) % 360));
            avatar.initActionAppends();
            avatar.appendAction(AvatarAction.POSTURE, this._posture, this._postureParameter);
            avatar.endActionAppends();

            if((this._headAngle !== this._angle) && (this._posture !== AvatarAction.POSTURE_LAY)) avatar.setDirectionAngle(AvatarSetType.HEAD, (((this._headAngle - 112.5) + 360) % 360));

            const texture = avatar.processAsTexture(AvatarSetType.FULL, false);

            if(!texture) return new Rectangle();

            const { pixels, width, height } = TextureUtils.getPixels(texture);
            let minX = width;
            let minY = height;
            let maxX = -1;
            let maxY = -1;

            for(let y = 0; y < height; y++)
            {
                for(let x = 0; x < width; x++)
                {
                    if(!pixels[(((y * width) + x) * 4) + 3]) continue;

                    if(x < minX) minX = x;
                    if(x > maxX) maxX = x;
                    if(y < minY) minY = y;
                    if(y > maxY) maxY = y;
                }
            }

            if(maxX < 0) return new Rectangle();

            let canvasOffsets = avatar.getCanvasOffsets();

            if(!canvasOffsets || (canvasOffsets.length < 3)) canvasOffsets = AvatarVisualization.DEFAULT_CANVAS_OFFSETS;

            const ratio = (texture.width / width);
            const bounds = new Rectangle((minX * ratio), (minY * ratio), (((maxX - minX) + 1) * ratio), (((maxY - minY) + 1) * ratio));

            bounds.x += (canvasOffsets[0] - (texture.width / 2));
            bounds.y += (((-(texture.height) + (this._scale / 4)) + canvasOffsets[1]) + this._postureOffset);

            if(this._isLaying)
            {
                bounds.x += (this._layXOffset - this._layYOffset);
                bounds.y += Math.floor((this._layXOffset + this._layYOffset) / 2);
            }

            return bounds;
        }
        finally
        {
            avatar.dispose();
        }
    }

    public get habbiconFacingDirection(): number
    {
        if(!this._avatarImage) return 0;

        return AvatarVisualization.resolveHabbiconFacingDirection(this._avatarImage.getDirection());
    }

    private static resolveHabbiconFacingDirection(direction: number): number
    {
        const facing = ((direction % 8) + 8) % 8;

        if(facing <= 2) return 1;

        if((facing >= 4) && (facing <= 6)) return -1;

        return 0;
    }

    private normalizeDirectionAngle(angle: number): number
    {
        return ((angle % 360) + 360) % 360;
    }

    public get angle(): number
    {
        return this._angle;
    }

    public get disposed(): boolean
    {
        return this._disposed;
    }
}
