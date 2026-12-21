import { AlphaTolerance, IObjectVisualizationData, IRoomGeometry, IRoomObjectSprite } from '@volt/api';
import { Vector3d } from '@volt/utils';
import { BLEND_MODES, Texture } from 'pixi.js';
import { RoomObjectSpriteVisualization } from '../visualization/RoomObjectSpriteVisualization';
import { CompanionAssetLibrary, CompanionAssetSet, ICompanionAction, ICompanionActions, ICompanionParticleConfig } from './CompanionAssetLibrary';
import { CompanionEffects } from './CompanionEffects';
import { CompanionLogic } from './CompanionLogic';
import { CompanionState } from './CompanionState';

class CompanionParticle
{
    public active: boolean = false;
    public x: number = 0;
    public y: number = 0;
    public z: number = 0;
    public vx: number = 0;
    public vy: number = 0;
    public age: number = 0;
    public life: number = 0;
    public texture: number = 0;
    public phase: number = 0;
    public kind: number = 0;
    public front: boolean = false;
}

export class CompanionVisualization extends RoomObjectSpriteVisualization
{
    private static SHADOW: number = 0;
    private static CIRCLE: number = 1;
    private static AURA: number = 2;
    private static BODY: number = 3;
    private static GLOW: number = 4;
    private static RING: number = 5;
    private static BURST: number = 6;
    private static REWARD_GLOW: number = 7;
    private static REWARD_TEXT: number = 8;
    private static ORBIT_START: number = 9;
    private static ORBIT_MAX: number = 6;
    private static TRAIL_START: number = 15;
    private static TRAIL_MAX: number = 28;
    private static IDLE_START: number = 43;
    private static IDLE_MAX: number = 6;
    private static SPARK_START: number = 49;
    private static SPARK_MAX: number = 16;
    private static UNDER: number = 65;
    private static AURA_DARK: number = 66;
    private static FLAP_START: number = 67;
    private static FLAP_MAX: number = 16;
    private static TOTAL: number = 83;
    private static TWINKLE: string[] = [ '_0', '_1', '_2', '_3' ];
    private static IDLE_KINDS: string[] = [ 'idle', 'dark', 'smoke' ];
    private static SPARK_KINDS: string[] = [ 'burst', 'darkBurst', 'ignite' ];
    private static FLAP_KINDS: string[] = [ 'flap', 'flapDark' ];
    private static ANIMATIONS: string[] = [ 'hover', 'move', 'dark' ];
    private static SPARK_BURST: number = 0;
    private static SPARK_DARK: number = 1;
    private static SPARK_IGNITE: number = 2;
    private static RING_DURATION: number = 480;
    private static ACTION_DARK: string = 'dark';

    private _assets: CompanionAssetSet;
    private _geometryId: number;
    private _projectionScale: number;
    private _ux: number;
    private _uy: number;
    private _vx: number;
    private _vy: number;
    private _wx: number;
    private _wy: number;
    private _depthPerHeight: number;
    private _depth: number;
    private _readyAt: number;
    private _lastUpdate: number;
    private _animationTime: number;
    private _onScreen: boolean;
    private _trail: CompanionParticle[];
    private _idle: CompanionParticle[];
    private _sparks: CompanionParticle[];
    private _flap: CompanionParticle[];
    private _trailBudget: number;
    private _idleBudget: number;
    private _spawnHandled: number;
    private _despawnHandled: number;
    private _teleportHandled: number;
    private _rewardHandled: number;
    private _rewardTexture: Texture;
    private _bodyNames: Map<string, string[][]>;
    private _sequenceNames: Map<string, string[]>;
    private _registered: boolean;
    private _flapKey: number;
    private _flapBurst: boolean;
    private _action: ICompanionAction;
    private _actionIndex: number;
    private _actionStart: number;
    private _actionFrozen: number;
    private _actionBurst: boolean;
    private _actionDelay: number;
    private _idleSince: number;
    private _actionAnimation: string;
    private _actionFrame: number;
    private _actionFrames: number;
    private _stoneFrame: number;
    private _stoneCount: number;
    private _frozen: boolean;
    private _flame: number;
    private _darkness: number;
    private _bobFactor: number;
    private _sink: number;
    private _lastSink: number;
    private _smoking: boolean;
    private _igniteAt: number;
    private _igniteDuration: number;
    private _igniteSink: number;
    private _ringAt: number;
    private _flightX: number;
    private _flightY: number;
    private _flightLift: number;
    private _flightHeight: number;
    private _flightDirection: number;
    private _flightApex: number;
    private _flightLanded: number;

    constructor()
    {
        super();

        this._assets = null;
        this._geometryId = -1;
        this._projectionScale = -1;
        this._ux = 0;
        this._uy = 0;
        this._vx = 0;
        this._vy = 0;
        this._wx = 0;
        this._wy = 0;
        this._depthPerHeight = 0;
        this._depth = 0;
        this._readyAt = -1;
        this._lastUpdate = -1;
        this._animationTime = 0;
        this._onScreen = true;
        this._trail = this.createPool(CompanionVisualization.TRAIL_MAX);
        this._idle = this.createPool(CompanionVisualization.IDLE_MAX);
        this._sparks = this.createPool(CompanionVisualization.SPARK_MAX);
        this._flap = this.createPool(CompanionVisualization.FLAP_MAX);
        this._trailBudget = 0;
        this._idleBudget = 0;
        this._spawnHandled = -1;
        this._despawnHandled = -1;
        this._teleportHandled = -1;
        this._rewardHandled = 0;
        this._rewardTexture = null;
        this._bodyNames = new Map();
        this._sequenceNames = new Map();
        this._registered = false;
        this._flapKey = -1;
        this._flapBurst = false;
        this._action = null;
        this._actionIndex = -1;
        this._actionStart = -1;
        this._actionFrozen = -1;
        this._actionBurst = false;
        this._actionDelay = 0;
        this._idleSince = -1;
        this._actionAnimation = null;
        this._actionFrame = 0;
        this._actionFrames = 1;
        this._stoneFrame = -1;
        this._stoneCount = 1;
        this._frozen = false;
        this._flame = 1;
        this._darkness = 0;
        this._bobFactor = 1;
        this._sink = 0;
        this._lastSink = 0;
        this._smoking = false;
        this._igniteAt = -1;
        this._igniteDuration = 1;
        this._igniteSink = 0;
        this._ringAt = -1;
        this._flightX = 0;
        this._flightY = 0;
        this._flightLift = 0;
        this._flightHeight = 0;
        this._flightDirection = 0;
        this._flightApex = 0;
        this._flightLanded = 0;
    }

    private createPool(size: number): CompanionParticle[]
    {
        const pool: CompanionParticle[] = [];

        for(let i = 0; i < size; i++) pool.push(new CompanionParticle());

        return pool;
    }

    public initialize(data: IObjectVisualizationData): boolean
    {
        this.createSprites(CompanionVisualization.TOTAL);

        for(let i = 0; i < CompanionVisualization.TOTAL; i++)
        {
            const sprite = this.getSprite(i);

            if(!sprite) continue;

            sprite.alphaTolerance = AlphaTolerance.MATCH_NOTHING;
            sprite.clickHandling = false;
            sprite.visible = false;
            sprite.tag = 'companion';
        }

        if(!this._registered)
        {
            CompanionEffects.register();

            this._registered = true;
        }

        return true;
    }

    public dispose(): void
    {
        this.releaseRewardTexture();

        if(this._assets)
        {
            this._assets.removeReference();

            this._assets = null;
        }

        if(this._registered)
        {
            CompanionEffects.unregister();

            this._registered = false;
        }

        this._bodyNames.clear();
        this._sequenceNames.clear();

        super.dispose();
    }

    public get updatesEveryFrame(): boolean
    {
        return true;
    }

    public setScreenVisibility(visible: boolean): void
    {
        this._onScreen = visible;
    }

    private releaseRewardTexture(): void
    {
        if(!this._rewardTexture) return;

        const sprite = this.getSprite(CompanionVisualization.REWARD_TEXT);

        if(sprite) sprite.texture = null;

        this._rewardTexture.destroy(true);
        this._rewardTexture = null;
    }

    private bodyName(animation: string, direction: number, frame: number, frames: number): string
    {
        let table = this._bodyNames.get(animation);

        if(!table || (table[0].length !== frames))
        {
            table = [];

            for(let d = 0; d < 8; d++)
            {
                const row: string[] = [];

                for(let f = 0; f < frames; f++) row.push(animation + '_' + d + '_' + f);

                table.push(row);
            }

            this._bodyNames.set(animation, table);
        }

        const row = table[direction] || table[0];

        return row[frame % row.length];
    }

    private sequenceName(config: ICompanionParticleConfig, particle: CompanionParticle, progress: number): string
    {
        const base = config.textures[particle.texture % config.textures.length];
        const count = Math.max(1, config.sequence || 1);
        let names = this._sequenceNames.get(base);

        if(!names || (names.length !== count))
        {
            names = [];

            for(let i = 0; i < count; i++) names.push(base + '_' + i);

            this._sequenceNames.set(base, names);
        }

        return names[Math.min(count - 1, Math.floor(progress * count))];
    }

    private static blend(config: ICompanionParticleConfig): BLEND_MODES
    {
        return (config.blend === 'normal') ? 'normal' : 'add';
    }

    private updateProjection(geometry: IRoomGeometry, scale: number): void
    {
        if((geometry.updateId === this._geometryId) && (scale === this._projectionScale)) return;

        const origin = geometry.getScreenPosition(new Vector3d(0, 0, 0));
        const axisX = geometry.getScreenPosition(new Vector3d(1, 0, 0));
        const axisY = geometry.getScreenPosition(new Vector3d(0, 1, 0));
        const axisZ = geometry.getScreenPosition(new Vector3d(0, 0, 1));

        if(!origin || !axisX || !axisY || !axisZ) return;

        this._ux = axisX.x - origin.x;
        this._uy = axisX.y - origin.y;
        this._vx = axisY.x - origin.x;
        this._vy = axisY.y - origin.y;
        this._wx = axisZ.x - origin.x;
        this._wy = axisZ.y - origin.y;
        this._depthPerHeight = axisZ.z - origin.z;
        this._geometryId = geometry.updateId;
        this._projectionScale = scale;
    }

    private hideAll(): void
    {
        let changed = false;

        for(let i = 0; i < this.totalSprites; i++)
        {
            const sprite = this.getSprite(i);

            if(sprite && sprite.visible)
            {
                sprite.visible = false;
                changed = true;
            }
        }

        if(changed) this.updateSpriteCounter++;
    }

    private place(index: number, texture: Texture, offsetX: number, offsetY: number, alpha: number, blend: BLEND_MODES, depth: number): IRoomObjectSprite
    {
        const sprite = this.getSprite(index);

        if(!sprite) return null;

        if(!texture || (alpha <= 0))
        {
            sprite.visible = false;

            return sprite;
        }

        sprite.texture = texture;
        sprite.offsetX = Math.round(offsetX);
        sprite.offsetY = Math.round(offsetY);
        sprite.alpha = Math.max(0, Math.min(255, Math.round(alpha)));
        sprite.blendMode = blend;
        sprite.relativeDepth = this._depth + depth;
        sprite.visible = true;

        return sprite;
    }

    private placeEffect(index: number, scale: number, name: string, x: number, y: number, alpha: number, blend: BLEND_MODES, depth: number): void
    {
        const assets = this._assets;
        const frame = assets.getEffectFrame(scale, name);

        if(!frame)
        {
            this.place(index, null, 0, 0, 0, blend, depth);

            return;
        }

        this.place(index, assets.getEffectTexture(scale, name), x - frame.ox, y - frame.oy, alpha, blend, depth);
    }

    private hide(index: number): void
    {
        const sprite = this.getSprite(index);

        if(sprite) sprite.visible = false;
    }

    private static clamp(value: number): number
    {
        return (value < 0) ? 0 : ((value > 1) ? 1 : value);
    }

    private static easeOut(value: number): number
    {
        const t = CompanionVisualization.clamp(value);

        return 1 - ((1 - t) * (1 - t) * (1 - t));
    }

    private static easeInOut(value: number): number
    {
        const t = CompanionVisualization.clamp(value);

        return t * t * (3 - (2 * t));
    }

    public update(geometry: IRoomGeometry, time: number, update: boolean, skipUpdate: boolean): void
    {
        const object = this.object;

        if(!object || !geometry) return;

        const logic = object.logic;

        if(!(logic instanceof CompanionLogic)) return;

        const state = logic.state;

        if(!this._assets)
        {
            this._assets = CompanionAssetLibrary.get(state.assetKey);

            if(this._assets) this._assets.addReference();
        }

        if(!this._assets || !this._assets.ready)
        {
            this.hideAll();

            return;
        }

        if(this._readyAt < 0) this._readyAt = time;

        if(!this._onScreen && (this._lastUpdate >= 0) && ((time - this._lastUpdate) < 200) && !update) return;

        const delta = (this._lastUpdate < 0) ? 0 : Math.min(250, Math.max(0, time - this._lastUpdate));

        this._lastUpdate = time;

        const assets = this._assets;
        const scale = assets.resolveScale(geometry.scale);

        if(scale <= 0)
        {
            this.hideAll();

            return;
        }

        this.updateProjection(geometry, scale);

        this._depth = -this._depthPerHeight * state.hoverHeight;

        const pixel = scale / 64;
        const location = object.getLocation();
        let level = CompanionEffects.resolve(location, state.isOwn);

        if(!this._onScreen) level = Math.min(level, CompanionEffects.LEVEL_LOW);

        let speed = 1;

        if(state.posture === CompanionState.POSTURE_DANCE) speed = 1.45;
        else if(state.posture === CompanionState.POSTURE_SIT) speed = 0.75;
        else if(state.posture === CompanionState.POSTURE_LAY) speed = 0.6;

        if(!this._frozen) this._animationTime += delta * speed;

        const flying = this.updateFlight(state, time, level, pixel);
        const spawnConfig = assets.getAnimation('spawn');
        const spawnDuration = (spawnConfig && spawnConfig.duration) || 950;
        const despawning = (state.despawnStart >= 0) && state.despawnAnimated;
        const spawning = (state.spawnStart >= 0) && state.spawnAnimated && ((time - Math.max(state.spawnStart, this._readyAt)) < spawnDuration);
        let animationName = (state.moving || flying) ? 'move' : 'hover';
        const animation = assets.getAnimation(animationName);
        let frames = (animation && animation.frames) || 8;
        const fps = (animation && animation.fps) || 10;
        let frameIndex = Math.floor((this._animationTime * fps) / 1000) % frames;
        const busy = state.moving || flying || despawning || spawning || (state.posture !== CompanionState.POSTURE_STAND) || (level <= CompanionEffects.LEVEL_OFF);

        this.updateAction(state, time, level, busy, frameIndex);

        if(this._actionAnimation)
        {
            animationName = this._actionAnimation;
            frameIndex = this._actionFrame;
            frames = this._actionFrames;
        }

        const direction = flying ? this._flightDirection : state.direction;
        const bobConfig = assets.getAnimation('bob');
        const dancing = (state.posture === CompanionState.POSTURE_DANCE);
        const bobAmplitude = ((bobConfig && bobConfig.amplitude) || 3) * pixel * (dancing ? 2 : 1);
        const bobPeriod = dancing ? 820 : ((bobConfig && bobConfig.period) || 2600);
        const bob = (Math.sin((time * Math.PI * 2) / bobPeriod) * bobAmplitude * this._bobFactor) + (this._sink * pixel);
        const sway = dancing ? Math.sin((time * Math.PI * 2) / 1640) * 4 * pixel : 0;

        let bodyAlpha = 255;
        let bodyLift = 0;
        let glowAlpha = 0;
        let effectsAlpha = 1;
        let ringFrame = -1;
        let burstFrame = -1;
        const ringFrames = (assets.getAnimation('ring') && assets.getAnimation('ring').frames) || 8;
        const burstFrames = (assets.getAnimation('burst') && assets.getAnimation('burst').frames) || 8;

        if(despawning)
        {
            const config = assets.getAnimation('despawn');
            const duration = (config && config.duration) || 700;
            const progress = CompanionVisualization.clamp((time - state.despawnStart) / duration);

            if(this._despawnHandled !== state.despawnStart)
            {
                this._despawnHandled = state.despawnStart;
                this.emitSparks(level, 0, 0, CompanionVisualization.SPARK_BURST);
            }

            bodyAlpha = 255 * (1 - CompanionVisualization.clamp((progress - 0.1) / 0.55));
            bodyLift = -((config && config.rise) || 16) * pixel * progress * progress;
            glowAlpha = 235 * ((progress < 0.25) ? (progress / 0.25) : (1 - CompanionVisualization.clamp((progress - 0.25) / 0.6)));
            effectsAlpha = 1 - progress;
            burstFrame = (progress < 0.6) ? Math.floor((progress / 0.6) * burstFrames) : -1;
        }
        else if(state.spawnStart >= 0 && state.spawnAnimated)
        {
            const progress = CompanionVisualization.clamp((time - Math.max(state.spawnStart, this._readyAt)) / spawnDuration);

            if(progress < 1)
            {
                if(this._spawnHandled !== state.spawnStart)
                {
                    this._spawnHandled = state.spawnStart;
                    this.emitSparks(level, 0, 0, CompanionVisualization.SPARK_BURST);
                }

                bodyAlpha = 255 * CompanionVisualization.easeOut((progress - 0.2) / 0.55);
                bodyLift = -((spawnConfig && spawnConfig.drop) || 22) * pixel * (1 - CompanionVisualization.easeOut(progress / 0.8));
                glowAlpha = 235 * ((progress < 0.35) ? (progress / 0.35) : (1 - ((progress - 0.35) / 0.65)));
                effectsAlpha = CompanionVisualization.clamp(progress / 0.6);
                ringFrame = (progress < 0.6) ? Math.floor((progress / 0.6) * ringFrames) : -1;
                burstFrame = ((progress >= 0.1) && (progress < 0.7)) ? Math.floor(((progress - 0.1) / 0.6) * burstFrames) : -1;
            }
        }

        if((state.teleportAt >= 0) && (this._teleportHandled !== state.teleportAt))
        {
            this._teleportHandled = state.teleportAt;
            this.emitSparks(Math.min(level, CompanionEffects.LEVEL_LOW), 0, 0, CompanionVisualization.SPARK_BURST);
        }

        if((state.teleportAt >= 0) && ((time - state.teleportAt) < 320))
        {
            const progress = (time - state.teleportAt) / 320;

            glowAlpha = Math.max(glowAlpha, 200 * (1 - progress));
        }

        if((this._igniteAt >= 0) && ((time - this._igniteAt) < this._igniteDuration))
        {
            glowAlpha = Math.max(glowAlpha, 255 * (1 - ((time - this._igniteAt) / this._igniteDuration)));
        }

        if((ringFrame < 0) && (this._ringAt >= 0) && ((time - this._ringAt) < CompanionVisualization.RING_DURATION))
        {
            ringFrame = Math.floor(((time - this._ringAt) / CompanionVisualization.RING_DURATION) * ringFrames);
        }

        const baseX = sway;
        const baseY = bob + bodyLift;
        const centerX = baseX + this._flightX;
        const centerY = baseY + this._flightY - this._flightLift;
        const bodyFrameName = (this._stoneFrame >= 0) ? this.bodyName('stone', direction, this._stoneFrame, this._stoneCount) : this.bodyName(animationName, direction, frameIndex, frames);
        const bodyFrame = assets.getBodyFrame(scale, bodyFrameName);

        if(bodyFrame) this.place(CompanionVisualization.BODY, assets.getBodyTexture(scale, bodyFrameName), centerX - bodyFrame.ox, centerY - bodyFrame.oy, bodyAlpha, 'normal', 0);
        else this.hide(CompanionVisualization.BODY);

        const glowName = 'glow_' + direction;
        const glowFrame = assets.getBodyFrame(scale, glowName);

        if(glowFrame && (glowAlpha > 0)) this.place(CompanionVisualization.GLOW, assets.getBodyTexture(scale, glowName), centerX - glowFrame.ox, centerY - glowFrame.oy, glowAlpha, 'add', -0.0005);
        else this.hide(CompanionVisualization.GLOW);

        const groundX = -this._wx * state.hoverHeight;
        const groundY = -this._wy * state.hoverHeight;
        const altitude = (this._flightHeight > 0) ? (1 - (0.55 * (this._flightLift / this._flightHeight))) : 1;

        this.placeEffect(CompanionVisualization.SHADOW, scale, 'shadow', groundX + this._flightX, groundY, 215 * (bodyAlpha / 255) * altitude, 'normal', 0.008);

        const effectsOn = (level > CompanionEffects.LEVEL_OFF);
        const circleX = -this._wx * 0.62;
        const circleY = -this._wy * 0.62 + (bob * 0.35);

        if(effectsOn)
        {
            const circle = assets.getAnimation('circle');
            const circleFrames = (circle && circle.frames) || 16;
            const circleFps = (circle && circle.fps) || 12;
            const auraConfig = assets.getAnimation('aura');
            const auraPeriod = (auraConfig && auraConfig.period) || 2400;
            const auraMin = (auraConfig && auraConfig.min) || 0.3;
            const auraMax = (auraConfig && auraConfig.max) || 0.7;
            const pulse = 0.5 + (0.5 * Math.sin((time * Math.PI * 2) / auraPeriod));
            const dark = (this._darkness > 0.5);
            const circleName = (dark && assets.getEffectFrame(scale, 'circle_dark_0')) ? 'circle_dark_' : 'circle_';

            this.placeEffect(CompanionVisualization.CIRCLE, scale, circleName + (Math.floor((time * circleFps) / 1000) % circleFrames), circleX, circleY, 205 * effectsAlpha * (0.35 + (0.65 * this._flame)), 'add', 0.006);
            this.placeEffect(CompanionVisualization.AURA, scale, 'aura', centerX, centerY, 255 * (auraMin + ((auraMax - auraMin) * pulse)) * effectsAlpha * this._flame * (1 - this._darkness), 'add', 0.004);

            if(this._darkness > 0) this.placeEffect(CompanionVisualization.AURA_DARK, scale, 'aura_dark', centerX, centerY, 210 * this._darkness * (0.8 + (0.2 * pulse)) * effectsAlpha, 'normal', 0.0045);
            else this.hide(CompanionVisualization.AURA_DARK);

            const under = assets.getAnimation('under');

            if(under)
            {
                const underFrames = under.frames || 8;
                const underFps = under.fps || 10;
                const underName = (dark && assets.getEffectFrame(scale, 'under_dark_0')) ? 'under_dark_' : 'under_';

                this.placeEffect(CompanionVisualization.UNDER, scale, underName + (Math.floor((time * underFps) / 1000) % underFrames), circleX, circleY, 225 * effectsAlpha * this._flame, 'add', 0.0058);
            }
            else
            {
                this.hide(CompanionVisualization.UNDER);
            }
        }
        else
        {
            this.hide(CompanionVisualization.CIRCLE);
            this.hide(CompanionVisualization.AURA);
            this.hide(CompanionVisualization.AURA_DARK);
            this.hide(CompanionVisualization.UNDER);
        }

        if(ringFrame >= 0) this.placeEffect(CompanionVisualization.RING, scale, 'ring_' + Math.min(ringFrames - 1, ringFrame), circleX, circleY, 255, 'add', 0.005);
        else this.hide(CompanionVisualization.RING);

        if(burstFrame >= 0) this.placeEffect(CompanionVisualization.BURST, scale, 'burst_' + Math.min(burstFrames - 1, burstFrame), centerX, centerY, 255, 'add', -0.001);
        else this.hide(CompanionVisualization.BURST);

        this.updateReward(state, time, scale, pixel, baseX, baseY, centerX, centerY);
        this.updateOrbit(time, scale, pixel, level, centerX, centerY, effectsAlpha * this._flame);
        this.updateTrail(state, location, delta, scale, pixel, level, effectsAlpha);
        this.updateIdle(state, delta, scale, pixel, level, centerX, centerY, effectsAlpha);
        this.updateFlap(animationName, direction, frameIndex, delta, scale, pixel, level, centerX, centerY, effectsAlpha, flying ? 2 : 1);
        this.updateSparks(delta, scale, pixel, centerX, centerY);

        this.updateSpriteCounter++;
    }

    private nextDelay(actions: ICompanionActions): number
    {
        const minimum = actions.delay[0];
        const maximum = Math.max(minimum, actions.delay[1]);

        return minimum + (Math.random() * (maximum - minimum));
    }

    private updateAction(state: CompanionState, time: number, level: number, busy: boolean, frameIndex: number): void
    {
        const actions = this._assets.actions;

        this._actionAnimation = null;
        this._stoneFrame = -1;
        this._frozen = false;
        this._flame = 1;
        this._darkness = 0;
        this._bobFactor = 1;
        this._sink = 0;
        this._smoking = false;

        if(!actions) return;

        if(this._actionStart < 0)
        {
            if(busy)
            {
                this._idleSince = -1;
            }
            else
            {
                if(this._idleSince < 0)
                {
                    this._idleSince = time;
                    this._actionDelay = this.nextDelay(actions);
                }

                if((time - this._idleSince) >= this._actionDelay)
                {
                    this._actionIndex = (this._actionIndex + 1) % actions.list.length;
                    this._action = actions.list[this._actionIndex];
                    this._actionStart = time;
                    this._actionFrozen = -1;
                    this._actionBurst = false;
                }
            }
        }
        else if(busy)
        {
            this.endAction(actions, time, level);
        }

        if(this._actionStart >= 0)
        {
            if(this._action.name === CompanionVisualization.ACTION_DARK) this.updateDark(actions, time, level);
            else this.updatePetrify(actions, time, level, frameIndex);
        }

        if((this._igniteAt >= 0) && ((time - this._igniteAt) < this._igniteDuration))
        {
            const progress = (time - this._igniteAt) / this._igniteDuration;

            this._flame = Math.min(this._flame, progress);
            this._bobFactor = Math.min(this._bobFactor, progress);
            this._sink = Math.max(this._sink, this._igniteSink * (1 - progress));
        }

        this._lastSink = this._sink;
    }

    private endAction(actions: ICompanionActions, time: number, level: number): void
    {
        const action = this._action;
        const petrified = !!action && (action.name !== CompanionVisualization.ACTION_DARK) && (this._actionFrozen >= 0);

        this._action = null;
        this._actionStart = -1;
        this._actionFrozen = -1;
        this._idleSince = time;
        this._actionDelay = this.nextDelay(actions);

        if(!petrified) return;

        this._igniteAt = time;
        this._igniteDuration = Math.max(1, action.ignite || 700);
        this._igniteSink = this._lastSink;
        this._ringAt = time;
        this._flapBurst = true;
        this.emitSparks(level, 0, 0, CompanionVisualization.SPARK_IGNITE);
    }

    private updateDark(actions: ICompanionActions, time: number, level: number): void
    {
        const action = this._action;
        const duration = Math.max(1, action.duration || 3600);
        const fade = Math.max(1, Math.min(duration / 2, action.fade || 350));
        const elapsed = time - this._actionStart;

        if(elapsed >= duration)
        {
            this.endAction(actions, time, level);

            return;
        }

        if(!this._actionBurst)
        {
            this._actionBurst = true;
            this.emitSparks(level, 0, 0, CompanionVisualization.SPARK_DARK);
        }

        const animation = this._assets.getAnimation(CompanionVisualization.ACTION_DARK);
        const frames = (animation && animation.frames) || 8;
        const fps = (animation && animation.fps) || 9;

        this._actionAnimation = CompanionVisualization.ACTION_DARK;
        this._actionFrames = frames;
        this._actionFrame = Math.floor((elapsed * fps) / 1000) % frames;
        this._darkness = (elapsed < fade) ? (elapsed / fade) : ((elapsed > (duration - fade)) ? ((duration - elapsed) / fade) : 1);
    }

    private updatePetrify(actions: ICompanionActions, time: number, level: number, frameIndex: number): void
    {
        const action = this._action;
        const stone = this._assets.getAnimation('stone');
        const steps = Math.max(1, (stone && stone.steps) || 4);
        const freeze = (stone && stone.freeze) || 0;
        const wait = action.wait || 1200;
        const creep = Math.max(1, action.creep || 900);
        const hold = Math.max(0, action.hold || 2600);
        const crack = Math.max(1, action.crack || 900);
        const sink = (typeof action.sink === 'number') ? action.sink : 3;

        if(this._actionFrozen < 0)
        {
            if((frameIndex !== freeze) && ((time - this._actionStart) < wait)) return;

            this._actionFrozen = time;
        }

        const elapsed = time - this._actionFrozen;

        if(elapsed >= (creep + hold + crack))
        {
            this.endAction(actions, time, level);

            return;
        }

        this._frozen = true;
        this._stoneCount = steps + 2;
        this._flame = 0;
        this._bobFactor = 0;

        if(elapsed < creep)
        {
            const progress = elapsed / creep;

            this._stoneFrame = Math.min(steps - 1, Math.floor(progress * steps));
            this._flame = 1 - progress;
            this._bobFactor = 1 - progress;
            this._smoking = true;
        }
        else if(elapsed < (creep + hold))
        {
            this._stoneFrame = steps;
            this._sink = sink * CompanionVisualization.easeOut((elapsed - creep) / 400);
        }
        else
        {
            const progress = (elapsed - creep - hold) / crack;

            this._stoneFrame = ((progress > 0.65) || (Math.sin(progress * progress * 40) > 0)) ? (steps + 1) : steps;
            this._sink = sink;
        }
    }

    private updateFlight(state: CompanionState, time: number, level: number, pixel: number): boolean
    {
        this._flightX = 0;
        this._flightY = 0;
        this._flightLift = 0;
        this._flightHeight = 0;
        this._flightDirection = state.direction;

        const reward = this._assets.getAnimation('reward');
        const flight = reward && reward.flight;

        if(!flight || (state.rewardStart < 0) || ((state.despawnStart >= 0) && state.despawnAnimated)) return false;

        const duration = Math.max(1, flight.duration || 2800);
        const elapsed = time - state.rewardStart;

        if(elapsed < 0) return false;

        if(elapsed >= duration)
        {
            if(this._flightLanded !== state.rewardSerial)
            {
                this._flightLanded = state.rewardSerial;

                if(elapsed < (duration + 600))
                {
                    this._ringAt = time;
                    this.emitSparks(level, 0, 0, CompanionVisualization.SPARK_IGNITE);
                }
            }

            return false;
        }

        const climb = Math.min(0.9, Math.max(0.05, flight.climb || 0.3));
        const height = (flight.height || 56) * pixel;
        const progress = elapsed / duration;

        this._flightHeight = height;

        if(progress < climb)
        {
            this._flightLift = height * CompanionVisualization.easeOut(progress / climb);

            return true;
        }

        if(this._flightApex !== state.rewardSerial)
        {
            this._flightApex = state.rewardSerial;
            this.emitSparks(level, 0, 0, CompanionVisualization.SPARK_BURST);
        }

        const dive = (progress - climb) / (1 - climb);
        const spins = Math.max(1, Math.round(flight.spins || 2));
        const turn = dive * spins * Math.PI * 2;
        const radius = (flight.radius || 24) * pixel * Math.sin(Math.PI * dive);

        this._flightLift = height * (1 - CompanionVisualization.easeInOut(dive));
        this._flightX = Math.sin(turn) * radius;
        this._flightY = (1 - Math.cos(turn)) * radius * 0.35;
        this._flightDirection = (state.direction + Math.floor(dive * spins * 8)) % 8;

        return true;
    }

    private updateReward(state: CompanionState, time: number, scale: number, pixel: number, baseX: number, baseY: number, centerX: number, centerY: number): void
    {
        const config = this._assets.getAnimation('reward');
        const duration = (config && config.duration) || 1900;
        const rise = ((config && config.rise) || 26) * pixel;

        if((state.rewardStart < 0) || ((time - state.rewardStart) >= duration))
        {
            this.hide(CompanionVisualization.REWARD_GLOW);
            this.hide(CompanionVisualization.REWARD_TEXT);

            if(this._rewardTexture && (state.rewardStart >= 0)) this.releaseRewardTexture();

            return;
        }

        if(this._rewardHandled !== state.rewardSerial)
        {
            this._rewardHandled = state.rewardSerial;
            this.releaseRewardTexture();

            if(state.rewardAmount > 0) this._rewardTexture = this.createRewardTexture(state.rewardAmount, scale);
        }

        const progress = (time - state.rewardStart) / duration;
        const glow = (progress < 0.2) ? (progress / 0.2) : (1 - ((progress - 0.2) / 0.8));

        this.placeEffect(CompanionVisualization.REWARD_GLOW, scale, 'reward', centerX, centerY, 235 * CompanionVisualization.clamp(glow), 'add', -0.002);

        if(this._rewardTexture)
        {
            const textAlpha = (progress < 0.12) ? (progress / 0.12) : ((progress > 0.7) ? (1 - ((progress - 0.7) / 0.3)) : 1);
            const lift = rise * CompanionVisualization.easeOut(progress);

            this.place(CompanionVisualization.REWARD_TEXT, this._rewardTexture, baseX - (this._rewardTexture.width / 2), baseY - (34 * pixel) - lift - this._rewardTexture.height, 255 * CompanionVisualization.clamp(textAlpha), 'normal', -0.003);
        }
        else
        {
            this.hide(CompanionVisualization.REWARD_TEXT);
        }
    }

    private createRewardTexture(amount: number, scale: number): Texture
    {
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');

        if(!context) return null;

        const size = (scale >= 64) ? 12 : 9;
        const text = '+' + Math.floor(amount).toLocaleString('tr-TR') + ' BONUS';
        const font = 'bold ' + size + 'px Ubuntu, Arial, sans-serif';

        context.font = font;

        const width = Math.ceil(context.measureText(text).width) + 8;
        const height = size + 8;

        canvas.width = width;
        canvas.height = height;
        context.font = font;
        context.textBaseline = 'middle';
        context.lineJoin = 'round';
        context.lineWidth = 3;
        context.strokeStyle = 'rgba(40,22,0,0.95)';
        context.strokeText(text, 4, height / 2);

        const gradient = context.createLinearGradient(0, 2, 0, height - 2);

        gradient.addColorStop(0, '#fff6c2');
        gradient.addColorStop(1, '#f5c542');
        context.fillStyle = gradient;
        context.fillText(text, 4, height / 2);

        return Texture.from(canvas, true);
    }

    private updateOrbit(time: number, scale: number, pixel: number, level: number, centerX: number, centerY: number, effectsAlpha: number): void
    {
        const config = this._assets.getParticles('orbit');
        const count = Math.min(CompanionVisualization.ORBIT_MAX, Math.round(CompanionEffects.quality(config && config.count, level)));

        for(let i = 0; i < CompanionVisualization.ORBIT_MAX; i++)
        {
            const index = CompanionVisualization.ORBIT_START + i;

            if(!config || (i >= count))
            {
                this.hide(index);

                continue;
            }

            const period = config.period || 4200;
            const angle = ((time * Math.PI * 2) / period) + ((i * Math.PI * 2) / count);
            const x = centerX + (Math.cos(angle) * (config.radiusX || 36) * pixel);
            const y = centerY - (4 * pixel) + (Math.sin(angle) * (config.radiusY || 15) * pixel) + (Math.sin((time / 320) + i) * (config.height || 4) * pixel);
            const textures = config.textures;
            const base = textures[i % textures.length];
            const twinkle = CompanionVisualization.TWINKLE[(Math.floor((time / 125) + i)) % 4];
            const alpha = (185 + (70 * Math.sin((time / 180) + (i * 1.7)))) * effectsAlpha;

            this.placeEffect(index, scale, base + twinkle, x, y, alpha, 'add', (Math.sin(angle) > 0) ? -0.0015 : 0.0015);
        }
    }

    private updateTrail(state: CompanionState, location: { x: number, y: number, z: number }, delta: number, scale: number, pixel: number, level: number, effectsAlpha: number): void
    {
        const config = this._assets.getParticles('trail');
        const zPixels = Math.abs(this._wy) || (scale / 2);

        if(config && state.moving && (level > CompanionEffects.LEVEL_OFF) && (delta > 0))
        {
            this._trailBudget += (CompanionEffects.quality(config.rate, level) * delta) / 1000;

            const speed = Math.sqrt((state.velocityX * state.velocityX) + (state.velocityY * state.velocityY));
            const backX = (speed > 0) ? (-state.velocityX / speed) : 0;
            const backY = (speed > 0) ? (-state.velocityY / speed) : 0;
            const limit = Math.min(CompanionVisualization.TRAIL_MAX, config.max || CompanionVisualization.TRAIL_MAX);

            while(this._trailBudget >= 1)
            {
                this._trailBudget -= 1;

                const particle = this.findFree(this._trail, limit);

                if(!particle) break;

                const spread = ((config.spread || 7) * pixel) / (scale / 2);

                particle.active = true;
                particle.x = location.x + (backX * 0.3) + ((Math.random() - 0.5) * spread);
                particle.y = location.y + (backY * 0.3) + ((Math.random() - 0.5) * spread);
                particle.z = location.z - 0.1 + (Math.random() * 0.25);
                particle.age = 0;
                particle.life = (config.life || 720) * (0.7 + (Math.random() * 0.6));
                particle.texture = Math.floor(Math.random() * config.textures.length);
                particle.phase = Math.floor(Math.random() * 4);
            }
        }
        else
        {
            this._trailBudget = 0;
        }

        const rise = config ? ((config.rise || 6) * pixel) / zPixels : 0;

        for(let i = 0; i < CompanionVisualization.TRAIL_MAX; i++)
        {
            const particle = this._trail[i];
            const index = CompanionVisualization.TRAIL_START + i;

            if(!particle.active || !config)
            {
                particle.active = false;
                this.hide(index);

                continue;
            }

            particle.age += delta;

            if(particle.age >= particle.life)
            {
                particle.active = false;
                this.hide(index);

                continue;
            }

            particle.z += (rise * delta) / particle.life;

            const dx = particle.x - location.x;
            const dy = particle.y - location.y;
            const dz = particle.z - location.z;
            const x = (this._ux * dx) + (this._vx * dy) + (this._wx * dz);
            const y = (this._uy * dx) + (this._vy * dy) + (this._wy * dz);
            const fade = 1 - (particle.age / particle.life);
            const name = config.textures[particle.texture % config.textures.length];
            const textureName = (name.indexOf('spark') === 0) ? (name + CompanionVisualization.TWINKLE[(particle.phase + Math.floor(particle.age / 120)) % 4]) : name;

            this.placeEffect(index, scale, textureName, x, y, 230 * fade * fade * effectsAlpha, 'add', 0.001);
        }
    }

    private idleConfig(kind: number): ICompanionParticleConfig
    {
        return this._assets.getParticles(CompanionVisualization.IDLE_KINDS[kind] || CompanionVisualization.IDLE_KINDS[0]);
    }

    private updateIdle(state: CompanionState, delta: number, scale: number, pixel: number, level: number, centerX: number, centerY: number, effectsAlpha: number): void
    {
        const kind = (this._darkness > 0.3) ? 1 : (this._smoking ? 2 : 0);
        const config = this.idleConfig(kind);
        const emitting = (kind > 0) || (this._flame > 0.9);

        if(config && emitting && !state.moving && (level > CompanionEffects.LEVEL_OFF) && (delta > 0))
        {
            this._idleBudget += (CompanionEffects.quality(config.rate, level) * delta) / 1000;

            while(this._idleBudget >= 1)
            {
                this._idleBudget -= 1;

                const particle = this.findFree(this._idle, CompanionVisualization.IDLE_MAX);

                if(!particle) break;

                const angle = Math.random() * Math.PI * 2;
                const radius = (config.spread || 26) * pixel * Math.sqrt(Math.random());

                particle.active = true;
                particle.kind = kind;
                particle.x = Math.cos(angle) * radius;
                particle.y = Math.sin(angle) * radius * 0.6;
                particle.vy = -((config.rise || 16) * pixel) / ((config.life || 1400) / 1000);
                particle.age = 0;
                particle.life = (config.life || 1400) * (0.75 + (Math.random() * 0.5));
                particle.texture = Math.floor(Math.random() * config.textures.length);
                particle.phase = Math.floor(Math.random() * 4);
            }
        }
        else
        {
            this._idleBudget = 0;
        }

        for(let i = 0; i < CompanionVisualization.IDLE_MAX; i++)
        {
            const particle = this._idle[i];
            const index = CompanionVisualization.IDLE_START + i;
            const particleConfig = particle.active ? this.idleConfig(particle.kind) : null;

            if(!particleConfig)
            {
                particle.active = false;
                this.hide(index);

                continue;
            }

            particle.age += delta;

            if(particle.age >= particle.life)
            {
                particle.active = false;
                this.hide(index);

                continue;
            }

            particle.y += (particle.vy * delta) / 1000;

            const progress = particle.age / particle.life;
            const alpha = (progress < 0.3) ? (progress / 0.3) : (1 - ((progress - 0.3) / 0.7));
            const name = particleConfig.sequence ? this.sequenceName(particleConfig, particle, progress) : (particleConfig.textures[particle.texture % particleConfig.textures.length] + CompanionVisualization.TWINKLE[(particle.phase + Math.floor(particle.age / 140)) % 4]);

            this.placeEffect(index, scale, name, centerX + particle.x, centerY + particle.y, 235 * alpha * effectsAlpha, CompanionVisualization.blend(particleConfig), (particle.y > 0) ? -0.0012 : 0.0012);
        }
    }

    private flapConfig(kind: number): ICompanionParticleConfig
    {
        return this._assets.getParticles(CompanionVisualization.FLAP_KINDS[kind] || CompanionVisualization.FLAP_KINDS[0]) || this._assets.getParticles(CompanionVisualization.FLAP_KINDS[0]);
    }

    private updateFlap(animationName: string, direction: number, frameIndex: number, delta: number, scale: number, pixel: number, level: number, centerX: number, centerY: number, effectsAlpha: number, boost: number): void
    {
        const assets = this._assets;
        const kind = (this._darkness > 0.5) ? 1 : 0;
        const config = this.flapConfig(kind);
        const animation = assets.getAnimation(animationName);
        const rows = (animation && animation.emitters) ? animation.emitters[direction] : null;
        const points = rows ? rows[frameIndex] : null;
        const key = ((((CompanionVisualization.ANIMATIONS.indexOf(animationName) + 1) * 8) + direction) * 64) + frameIndex;

        if(config && points && points.length && (level > CompanionEffects.LEVEL_OFF) && ((key !== this._flapKey) || this._flapBurst))
        {
            const burst = this._flapBurst;
            const emitFrames = config.emit ? config.emit[animationName] : null;

            if(burst || ((this._flame > 0.5) && emitFrames && (emitFrames.indexOf(frameIndex) >= 0)))
            {
                const count = burst ? Math.min(CompanionVisualization.FLAP_MAX, points.length * 2) : Math.round(CompanionEffects.quality(config.count, level) * boost);

                for(let i = 0; i < count; i++) this.emitFlame(config, kind, points[burst ? (i % points.length) : Math.floor(Math.random() * points.length)], pixel, centerX, centerY);
            }
        }

        this._flapKey = key;
        this._flapBurst = false;

        for(let i = 0; i < CompanionVisualization.FLAP_MAX; i++)
        {
            const particle = this._flap[i];
            const index = CompanionVisualization.FLAP_START + i;
            const particleConfig = particle.active ? this.flapConfig(particle.kind) : null;

            if(!particleConfig)
            {
                particle.active = false;
                this.hide(index);

                continue;
            }

            particle.age += delta;

            if(particle.age >= particle.life)
            {
                particle.active = false;
                this.hide(index);

                continue;
            }

            const seconds = delta / 1000;
            const drag = Math.max(0, 1 - (seconds * 1.8));

            particle.x += particle.vx * seconds * pixel;
            particle.y += particle.vy * seconds * pixel;
            particle.vx *= drag;
            particle.vy = (particle.vy * drag) - ((particleConfig.rise || 20) * seconds * 0.6);

            const progress = particle.age / particle.life;

            this.placeEffect(index, scale, this.sequenceName(particleConfig, particle, progress), particle.x, particle.y, 255 * (1 - (progress * progress)) * effectsAlpha, CompanionVisualization.blend(particleConfig), particle.front ? -0.0016 : 0.0016);
        }
    }

    private emitFlame(config: ICompanionParticleConfig, kind: number, point: number[], pixel: number, centerX: number, centerY: number): void
    {
        const particle = this.findFree(this._flap, CompanionVisualization.FLAP_MAX);

        if(!particle || !point || (point.length < 2)) return;

        const px = point[0] * pixel;
        const py = point[1] * pixel;
        const length = Math.sqrt((px * px) + (py * py)) || 1;
        const speed = (config.speed || 20) * (0.5 + (Math.random() * 0.7));

        particle.active = true;
        particle.kind = kind;
        particle.front = (point[2] > 0);
        particle.x = centerX + px;
        particle.y = centerY + py;
        particle.vx = (px / length) * speed;
        particle.vy = ((py / length) * speed * 0.5) - (config.rise || 20);
        particle.age = 0;
        particle.life = (config.life || 650) * (0.75 + (Math.random() * 0.5));
        particle.texture = Math.floor(Math.random() * config.textures.length);
        particle.phase = 0;
    }

    private sparkConfig(kind: number): ICompanionParticleConfig
    {
        return this._assets.getParticles(CompanionVisualization.SPARK_KINDS[kind] || CompanionVisualization.SPARK_KINDS[0]) || this._assets.getParticles(CompanionVisualization.SPARK_KINDS[0]);
    }

    private emitSparks(level: number, x: number, y: number, kind: number): void
    {
        const config: ICompanionParticleConfig = this._assets ? this.sparkConfig(kind) : null;

        if(!config || (level <= CompanionEffects.LEVEL_OFF)) return;

        const count = Math.min(CompanionVisualization.SPARK_MAX, Math.round(CompanionEffects.quality(config.count, level)));
        const speed = config.speed || 46;
        const life = config.life || 850;

        for(let i = 0; i < count; i++)
        {
            const particle = this.findFree(this._sparks, CompanionVisualization.SPARK_MAX);

            if(!particle) break;

            const angle = ((i / count) * Math.PI * 2) + (Math.random() * 0.4);
            const velocity = speed * (0.55 + (Math.random() * 0.6));

            particle.active = true;
            particle.kind = kind;
            particle.x = x;
            particle.y = y;
            particle.vx = Math.cos(angle) * velocity;
            particle.vy = (Math.sin(angle) * velocity * 0.6) - (speed * 0.25);
            particle.age = 0;
            particle.life = life * (0.7 + (Math.random() * 0.6));
            particle.texture = Math.floor(Math.random() * config.textures.length);
            particle.phase = Math.floor(Math.random() * 4);
        }
    }

    private updateSparks(delta: number, scale: number, pixel: number, centerX: number, centerY: number): void
    {
        for(let i = 0; i < CompanionVisualization.SPARK_MAX; i++)
        {
            const particle = this._sparks[i];
            const index = CompanionVisualization.SPARK_START + i;
            const config = particle.active ? this.sparkConfig(particle.kind) : null;

            if(!config)
            {
                particle.active = false;
                this.hide(index);

                continue;
            }

            particle.age += delta;

            if(particle.age >= particle.life)
            {
                particle.active = false;
                this.hide(index);

                continue;
            }

            const seconds = delta / 1000;
            const drag = Math.max(0, 1 - (seconds * 2.2));

            particle.x += particle.vx * seconds * pixel;
            particle.y += particle.vy * seconds * pixel;
            particle.vx *= drag;
            particle.vy = (particle.vy * drag) - (6 * seconds);

            const fade = 1 - (particle.age / particle.life);
            const name = config.textures[particle.texture % config.textures.length];
            const textureName = (name.indexOf('spark') === 0) ? (name + CompanionVisualization.TWINKLE[(particle.phase + Math.floor(particle.age / 110)) % 4]) : name;

            this.placeEffect(index, scale, textureName, centerX + particle.x, centerY + particle.y, 255 * fade, 'add', -0.0018);
        }
    }

    private findFree(pool: CompanionParticle[], limit: number): CompanionParticle
    {
        const size = Math.min(limit, pool.length);

        for(let i = 0; i < size; i++)
        {
            if(!pool[i].active) return pool[i];
        }

        return null;
    }
}
