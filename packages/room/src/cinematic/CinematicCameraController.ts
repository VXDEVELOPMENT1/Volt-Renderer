import { IRoomGeometry, IRoomRenderingCanvas, RoomObjectCategory } from '@volt/api';
import { GetEventDispatcher, RoomEngineCinematicEvent } from '@volt/events';
import { Vector3d } from '@volt/utils';
import { Point } from 'pixi.js';
import { CinematicCameraLayers } from './CinematicCameraLayers';
import { CinematicDarkness, DARKNESS_INNER_RATIOS } from './CinematicDarkness';
import { CinematicEasing, getCinematicEasing } from './CinematicEasing';
import { CinematicEffect, CinematicEffectType } from './CinematicEffect';
import { CinematicTween } from './CinematicTween';

export interface ICinematicOperation
{
    readonly code: number;
    readonly params: readonly number[];
    readonly text: string;
}

export const CinematicOperationCode = {
    STOP: 70,
    SHAKE: 71,
    MOVE: 72,
    FOLLOW: 73,
    ZOOM: 74,
    EFFECT: 75,
    CONTROL: 76,
    DARKNESS: 79,
    SPEECH: 80,
    CLOSE_SPEECH: 86
} as const;

/** What the camera control lets the user do; Volt locks its UI from this. */
export interface ICinematicCameraState
{
    readonly controlled: boolean;
    readonly allowWalk: boolean;
    readonly allowZoom: boolean;
    readonly allowSkip: boolean;
    readonly keepRoomSpeech: boolean;
    readonly chatEnabled: boolean;
    readonly allowClickUsers: boolean;
    readonly allowClickFurni: boolean;
}

export const CINEMATIC_CAMERA_FREE: ICinematicCameraState = Object.freeze({
    controlled: false,
    allowWalk: true,
    allowZoom: true,
    allowSkip: false,
    keepRoomSpeech: true,
    chatEnabled: true,
    allowClickUsers: true,
    allowClickFurni: true
});

/** The parts of the room engine the camera uses. */
export interface ICinematicCameraHost
{
    getCanvas(roomId: number): IRoomRenderingCanvas;
    setCanvasScale(roomId: number, scale: number): void;
    getObjectScreenLocation(roomId: number, objectId: number, category: number): Point;
    /** `figureBounds` uses only the visible figure pixels of an avatar, not its whole bounding rectangle. */
    getObjectCenterOffset(roomId: number, objectId: number, category: number, figureBounds?: boolean): Point;
    getBackgroundColor(roomId: number): number;
    getObjectInstanceId(roomId: number, objectId: number, category: number): number;
    getObjectIds(roomId: number, category: number): { objectId: number; instanceId: number }[];
    /** `engineControlled` stays on while the zoom goes back after the control ended. */
    setControl(roomId: number, engineControlled: boolean, state: ICinematicCameraState): void;
}

const LETTERBOX_DURATION = 350;
const FOLLOW_RESPONSE_PER_SECOND = 6;
const FOLLOW_MIN_PIXELS_PER_SECOND = 60;
const DARKNESS_TILE_FACTOR = 0.7071067811865476;

const param = (operation: ICinematicOperation, index: number): number => operation.params[index] ?? 0;
const flag = (operation: ICinematicOperation, index: number): boolean => param(operation, index) !== 0;

/** The Wired camera of one room for this user: control, zoom, move, follow, shake, effects and darkness. */
export class CinematicCameraController
{
    private _roomId: number;
    private _host: ICinematicCameraHost;
    private _layers: CinematicCameraLayers = null;
    private _layersCanvas: IRoomRenderingCanvas = null;
    private _state: ICinematicCameraState = CINEMATIC_CAMERA_FREE;

    private _controlled: boolean = false;
    private _restoring: boolean = false;
    private _savedCanvasScale: number = 1;
    private _savedGeometryScale: number = 64;
    private _letterbox: number = 0;
    private _viewWidth: number = 0;
    private _viewHeight: number = 0;

    private _zoomFrom: number = 1;
    private _zoomTo: number = 1;
    private _zoomDuration: number = 0;
    private _zoomTime: number = 0;

    private _moveFrom: Point = null;
    private _moveTarget: Vector3d = null;
    private _moveObjectId: number = -1;
    private _moveObjectCategory: number = 0;
    private _moveCenter: Point = null;
    private _moveDuration: number = 0;
    private _moveTime: number = 0;
    private _moveEasing: CinematicEasing = getCinematicEasing(1);

    private _followObjectId: number = -1;
    private _followCategory: number = 0;

    private _shakeDuration: number = 0;
    private _shakeTime: number = 0;
    private _shakeStrength: number = 0;

    private _effects: CinematicEffect[] = [];
    private _darkness: CinematicDarkness = null;

    constructor(roomId: number, host: ICinematicCameraHost)
    {
        this._roomId = roomId;
        this._host = host;
    }

    public dispose(): void
    {
        const canvas = this.canvas;

        canvas?.setEffectOffset(0, 0);

        if(this._controlled || this._restoring) this.restoreZoom();

        this._controlled = false;
        this._restoring = false;
        this._effects = [];
        this._darkness = null;
        this._letterbox = 0;
        this.setState(CINEMATIC_CAMERA_FREE);
        this.dispatchSpeech(RoomEngineCinematicEvent.SPEECH_CLOSE_ALL, null);
        GetEventDispatcher().dispatchEvent(new RoomEngineCinematicEvent(RoomEngineCinematicEvent.LETTERBOX, this._roomId));

        this._layers?.dispose();
        this._layers = null;
        this._layersCanvas = null;
    }

    public get state(): ICinematicCameraState
    {
        return this._state;
    }

    /** Height share of each letterbox bar, 0 to 1. */
    public get letterbox(): number
    {
        return this._letterbox;
    }

    public get isActive(): boolean
    {
        return this._controlled || this._restoring || (this._zoomDuration > 0) || (this._letterbox > 0) || (this._effects.length > 0) || !!this._darkness;
    }

    public applyOperation(operation: ICinematicOperation): void
    {
        const code = operation.code;

        if(!this._controlled && (code !== CinematicOperationCode.CONTROL) && (code !== CinematicOperationCode.STOP) && (code !== CinematicOperationCode.EFFECT) && (code !== CinematicOperationCode.DARKNESS)) return;

        this.canvas?.setEffectOffset(0, 0);

        switch(code)
        {
            case CinematicOperationCode.STOP:
                this.dispatchSpeech(RoomEngineCinematicEvent.SPEECH_CLOSE_ALL, null);

                if(flag(operation, 1))
                {
                    this.clearEffects();

                    if(this._darkness) this.transitionDarkness(0);
                }

                if(this._controlled)
                {
                    this._controlled = false;
                    this._moveTarget = null;
                    this._followObjectId = -1;
                    this._shakeDuration = 0;
                    this._restoring = true;
                    this.setState(CINEMATIC_CAMERA_FREE, true);
                    this.startZoom(this._savedCanvasScale * this._savedGeometryScale / this.geometryScale, param(operation, 0));

                    if(this._zoomDuration === 0) this.finishZoomRestore();
                }
                break;
            case CinematicOperationCode.SHAKE:
                this._shakeDuration = param(operation, 0);
                this._shakeTime = 0;
                this._shakeStrength = param(operation, 1);
                break;
            case CinematicOperationCode.MOVE:
                this._followObjectId = -1;
                this._moveFrom = this.currentFocus();
                this._moveTarget = new Vector3d(param(operation, 2) / 1000, param(operation, 3) / 1000, param(operation, 4) / 1000);
                this._moveObjectCategory = param(operation, 5);
                this._moveObjectId = param(operation, 6);
                this._moveCenter = null;
                this._moveDuration = Math.max(100, param(operation, 0));
                this._moveTime = 0;
                this._moveEasing = getCinematicEasing(param(operation, 1));
                break;
            case CinematicOperationCode.FOLLOW:
                this._moveTarget = null;
                this._followCategory = param(operation, 0);
                this._followObjectId = param(operation, 1);
                break;
            case CinematicOperationCode.ZOOM:
                this.startZoom(param(operation, 1) / 100, param(operation, 0));
                break;
            case CinematicOperationCode.EFFECT:
                this.applyEffect(operation);
                break;
            case CinematicOperationCode.CONTROL: {
                const canvas = this.canvas;

                if(!this._controlled && !this._restoring && canvas)
                {
                    this._savedCanvasScale = canvas.scale;
                    this._savedGeometryScale = this.geometryScale;
                }

                this._controlled = true;
                this._restoring = false;

                const keepRoomSpeech = flag(operation, 7);

                this.setState({
                    controlled: true,
                    allowWalk: flag(operation, 0),
                    allowZoom: flag(operation, 2),
                    allowSkip: flag(operation, 6),
                    keepRoomSpeech,
                    chatEnabled: keepRoomSpeech && flag(operation, 1),
                    allowClickUsers: flag(operation, 8),
                    allowClickFurni: flag(operation, 9)
                });
                this.startZoom(param(operation, 3) / 100, param(operation, 4));
                break;
            }
            case CinematicOperationCode.DARKNESS:
                this.applyDarkness(operation);
                break;
            case CinematicOperationCode.SPEECH:
            case CinematicOperationCode.CLOSE_SPEECH:
                this.dispatchSpeech(RoomEngineCinematicEvent.SPEECH, operation);
                break;
        }

        this.update(0);
    }

    /** The user zooms by hand: false when the camera control does not allow it. */
    public prepareManualZoom(): boolean
    {
        if(this._controlled && !this._state.allowZoom) return false;

        this._zoomDuration = 0;

        if(this._restoring) this.finishZoomRestore();

        this.canvas?.setEffectOffset(0, 0);

        return true;
    }

    public onObjectRemoved(objectId: number, category: number): void
    {
        if((objectId === this._followObjectId) && (category === this._followCategory)) this._followObjectId = -1;

        if(this._darkness && (objectId === this._darkness.targetId) && (category === this._darkness.targetCategory)) this._darkness.targetId = -1;
    }

    /** Moves the camera and the effects on; call before the room canvas renders. */
    public update(deltaTime: number): void
    {
        const canvas = this.canvas;

        if(!canvas || !this.isActive) return;

        canvas.setEffectOffset(0, 0);

        const width = this.viewWidth;
        const height = this.viewHeight;

        this.handleViewResize(canvas, width, height);

        if(this._zoomDuration > 0)
        {
            this._zoomTime += deltaTime;

            const ratio = Math.min(1, this._zoomTime / this._zoomDuration);

            this.setScale(Math.exp(Math.log(this._zoomFrom) + (Math.log(this._zoomTo) - Math.log(this._zoomFrom)) * ratio));

            if(ratio === 1)
            {
                this._zoomDuration = 0;

                if(this._restoring) this.finishZoomRestore();
            }
        }

        if(this._controlled && this._moveTarget) this.updateMove(deltaTime);

        if(this._controlled && (this._followObjectId >= 0) && (deltaTime > 0)) this.updateFollow(deltaTime, width, height);

        const offset = new Point();

        if(this._shakeDuration > 0)
        {
            this._shakeTime += deltaTime;

            const decay = Math.max(0, 1 - this._shakeTime / this._shakeDuration);
            const strength = this._shakeStrength * canvas.scale;

            offset.x += Math.sin(this._shakeTime * 0.113) * strength * decay;
            offset.y += Math.sin(this._shakeTime * 0.157 + 1.3) * strength * decay;

            if(decay === 0) this._shakeDuration = 0;
        }

        this.updateEffects(deltaTime, offset);

        if(this._darkness)
        {
            this._darkness.transition.advanceTime(deltaTime / 1000);

            if(this._darkness.transition.isComplete && (this._darkness.opacity === 0)) this._darkness = null;
        }

        if(this._controlled || this._restoring)
        {
            offset.x = Math.round(canvas.screenOffsetX + offset.x) - canvas.screenOffsetX;
            offset.y = Math.round(canvas.screenOffsetY + offset.y) - canvas.screenOffsetY;
        }

        canvas.setEffectOffset(offset.x, offset.y);

        const letterbox = this._controlled ? Math.min(1, this._letterbox + deltaTime / LETTERBOX_DURATION) : Math.max(0, this._letterbox - deltaTime / LETTERBOX_DURATION);

        if(letterbox !== this._letterbox)
        {
            this._letterbox = letterbox;
            GetEventDispatcher().dispatchEvent(new RoomEngineCinematicEvent(RoomEngineCinematicEvent.LETTERBOX, this._roomId));
        }
    }

    /** Draws the effects, the blur and the darkness over the room as the canvas shows it; call after the canvas renders. */
    public render(): void
    {
        const canvas = this.canvas;

        if(!canvas) return;

        if(!this.isActive)
        {
            this.disposeLayers();

            return;
        }

        this.ensureLayers(canvas);

        this._layers.renderEffects(this._effects, this.viewWidth, this.viewHeight, this._host.getBackgroundColor(this._roomId));
        this.renderDarkness(this.viewWidth, this.viewHeight);
    }

    private updateMove(deltaTime: number): void
    {
        this._moveTime += deltaTime;

        const ratio = (this._moveDuration === 0) ? 1 : Math.min(1, this._moveTime / this._moveDuration);
        const geometry = this.geometry;
        const target = geometry?.getScreenPoint(this._moveTarget);

        if(target)
        {
            if(!this._moveCenter)
            {
                const center = this._host.getObjectCenterOffset(this._roomId, this._moveObjectId, this._moveObjectCategory);

                if(center) this._moveCenter = new Point(center.x / geometry.scale, center.y / geometry.scale);
            }

            if(this._moveCenter)
            {
                target.x += this._moveCenter.x * geometry.scale;
                target.y += this._moveCenter.y * geometry.scale;
            }

            const eased = this._moveEasing(ratio);

            this.setFocus(new Point(this._moveFrom.x + (target.x - this._moveFrom.x) * eased, this._moveFrom.y + (target.y - this._moveFrom.y) * eased));
        }

        if(ratio === 1) this._moveTarget = null;
    }

    private updateFollow(deltaTime: number, width: number, height: number): void
    {
        const canvas = this.canvas;
        const location = this._host.getObjectScreenLocation(this._roomId, this._followObjectId, this._followCategory);

        if(!location)
        {
            this._followObjectId = -1;

            return;
        }

        const center = this._host.getObjectCenterOffset(this._roomId, this._followObjectId, this._followCategory, true);
        const scale = this.signedScale;

        if(center)
        {
            location.x += center.x * scale;
            location.y += center.y * scale;
        }

        const dx = width / 2 - location.x;
        const dy = height / 2 - location.y;

        if(dx === 0 && dy === 0) return;

        const distance = Math.sqrt(dx * dx + dy * dy);
        const part = Math.min(1, Math.max(1 - Math.exp(-FOLLOW_RESPONSE_PER_SECOND * deltaTime / 1000), FOLLOW_MIN_PIXELS_PER_SECOND * deltaTime / 1000 / distance));

        canvas.screenOffsetX += dx * part;
        canvas.screenOffsetY += dy * part;
    }

    private updateEffects(deltaTime: number, offset: Point): void
    {
        const canvasScale = this.canvas?.scale ?? 1;

        for(let i = this._effects.length - 1; i >= 0; i--)
        {
            const effect = this._effects[i];

            if(!this._controlled && CinematicEffect.requiresControl(effect.type))
            {
                this._effects.splice(i, 1);

                continue;
            }

            effect.time += deltaTime;
            effect.elapsed += deltaTime;

            const progress = (effect.duration === 0) ? 0 : Math.min(1, effect.elapsed / effect.duration);
            const fadingOut = effect.transition.getEndValue('strength') === 0;

            effect.transition.advanceTime(deltaTime / 1000);

            if(effect.transition.isComplete && fadingOut)
            {
                this._effects.splice(i, 1);

                continue;
            }

            if(!fadingOut)
            {
                if(effect.duration > 0 && progress >= 1)
                {
                    this._effects.splice(i, 1);

                    continue;
                }

                if(effect.type === CinematicEffectType.DAMAGE || effect.type === CinematicEffectType.FLASH || effect.type === CinematicEffectType.SHOCK)
                {
                    const fadeIn = effect.transition.totalTime * 1000;
                    const rest = Math.max(0, (effect.elapsed - fadeIn) / (effect.duration - fadeIn));

                    effect.opacity = Math.pow(1 - rest, 2);
                }
                else if(effect.type === CinematicEffectType.HEAL)
                {
                    effect.opacity = (progress < 0.5) ? 1 : Math.sin(progress * Math.PI);
                }
                else
                {
                    effect.opacity = (effect.duration > 0) ? Math.min(1, (effect.duration - effect.elapsed) / 200) : 1;
                }
            }

            const amount = effect.opacity * effect.strength;

            if(effect.type === CinematicEffectType.DIZZY)
            {
                const sway = amount * canvasScale;

                offset.x += Math.sin(effect.time * 0.0018) * 36 * sway;
                offset.y += Math.sin(effect.time * 0.0024) * 18 * sway;
            }
            else if(effect.type === CinematicEffectType.SHOCK && effect.shake)
            {
                offset.x += Math.sin(effect.time * 0.13) * 12 * amount;
                offset.y += Math.sin(effect.time * 0.17) * 12 * amount;
            }
        }
    }

    private applyEffect(operation: ICinematicOperation): void
    {
        const type = param(operation, 0);

        if(!this._controlled && CinematicEffect.requiresControl(type)) return;

        let duration = param(operation, 1);
        const stayActive = (duration === 0) && CinematicEffect.canStayActive(type);

        if(!stayActive) duration = Math.max(1000, duration);

        if(type === CinematicEffectType.CLEAR)
        {
            this.clearEffects(duration);

            return;
        }

        const strength = param(operation, 2) / 100;
        const existing = this._effects.find(effect => effect.type === type);

        if(existing)
        {
            if(strength > 0) existing.shake = flag(operation, 3);

            this.transitionEffect(existing, strength, duration);

            return;
        }

        if(strength === 0) return;

        const effect = new CinematicEffect();

        effect.type = type;
        effect.strength = 0;
        effect.shake = flag(operation, 3);

        this.transitionEffect(effect, strength, duration);
        this._effects.push(effect);
    }

    private clearEffects(duration: number = 1000): void
    {
        for(const effect of this._effects) this.transitionEffect(effect, 0, duration);
    }

    private transitionEffect(effect: CinematicEffect, strength: number, duration: number): void
    {
        effect.strength *= effect.opacity;
        effect.opacity = 1;
        effect.duration = duration;
        effect.elapsed = 0;

        let fade = Math.max(200, duration);

        if(strength > 0) fade = (effect.type === CinematicEffectType.HEAL) ? duration / 2 : ((duration === 0) ? 200 : Math.min(200, duration / 2));

        effect.transition = new CinematicTween(effect, fade / 1000);
        effect.transition.animate('strength', strength);
    }

    private applyDarkness(operation: ICinematicOperation): void
    {
        const turnOn = param(operation, 0) === 0;

        if(!this._darkness)
        {
            if(!turnOn) return;

            this._darkness = new CinematicDarkness();
        }

        const darkness = this._darkness;

        this.transitionDarkness(turnOn ? param(operation, 1) / 100 : 0, (param(operation, 5) === 1) ? 1 : 0.2);

        if(!turnOn) return;

        const previousCenter = (darkness.opacity > 0) ? this.darknessCenter : null;

        darkness.targetCategory = param(operation, 6);
        darkness.targetId = param(operation, 7);
        darkness.shape = param(operation, 3);
        darkness.centerOffsetX = 0;
        darkness.centerOffsetY = 0;

        const radius = param(operation, 2);
        const verticalScale = (darkness.shape === 1 || darkness.lightsObjects) ? 0.5 : 1;
        const innerRatio = DARKNESS_INNER_RATIOS[param(operation, 4)] ?? 0;

        if(darkness.opacity === 0)
        {
            darkness.radius = radius;
            darkness.verticalScale = verticalScale;
            darkness.innerRatio = innerRatio;
        }

        const center = this.darknessCenter;

        if(previousCenter && center)
        {
            const unit = this.geometryScale * this.signedScale;

            darkness.centerOffsetX = (previousCenter.x - center.x) / unit;
            darkness.centerOffsetY = (previousCenter.y - center.y) / unit;
        }

        darkness.transition.animate('radius', radius);
        darkness.transition.animate('verticalScale', verticalScale);
        darkness.transition.animate('innerRatio', innerRatio);
    }

    private transitionDarkness(opacity: number, seconds: number = 0.2): void
    {
        const darkness = this._darkness;

        darkness.transition = new CinematicTween(darkness, seconds);
        darkness.transition.animate('opacity', opacity);
        darkness.transition.animate('centerOffsetX', 0);
        darkness.transition.animate('centerOffsetY', 0);
    }

    private get darknessCenter(): Point
    {
        const darkness = this._darkness;

        if(!darkness || darkness.targetId < 0) return null;

        const location = this._host.getObjectScreenLocation(this._roomId, darkness.targetId, darkness.targetCategory);

        if(!location) return null;

        const center = this._host.getObjectCenterOffset(this._roomId, darkness.targetId, darkness.targetCategory);
        const signedScale = this.signedScale;

        if(center)
        {
            const factor = (darkness.verticalScale * 2 - 1) * signedScale;

            location.x += center.x * factor;
            location.y += center.y * factor;
        }

        const unit = this.geometryScale * signedScale;

        location.x += darkness.centerOffsetX * unit;
        location.y += darkness.centerOffsetY * unit;

        return location;
    }

    private renderDarkness(width: number, height: number): void
    {
        const darkness = this._darkness;

        if(!darkness)
        {
            this._layers.renderDarkness(null, null, 0, width, height, null);

            return;
        }

        const center = this.darknessCenter;
        const radiusX = darkness.radius * this.geometryScale * DARKNESS_TILE_FACTOR * (this.canvas?.scale ?? 1);
        const strengths = (darkness.lightsObjects && center) ? this.getLitObjects(center, radiusX) : null;

        this._layers.renderDarkness(darkness, center, radiusX, width, height, strengths);
    }

    private getLitObjects(center: Point, radiusX: number): Map<number, number>
    {
        const darkness = this._darkness;
        const strengths = new Map<number, number>();

        if(darkness.shape === 2)
        {
            const instanceId = this._host.getObjectInstanceId(this._roomId, darkness.targetId, darkness.targetCategory);

            if(instanceId >= 0) strengths.set(instanceId, 1);

            return strengths;
        }

        const radiusY = radiusX * darkness.verticalScale;

        for(const category of [ RoomObjectCategory.FLOOR, RoomObjectCategory.WALL, RoomObjectCategory.UNIT ])
        {
            for(const { objectId, instanceId } of this._host.getObjectIds(this._roomId, category))
            {
                const location = this._host.getObjectScreenLocation(this._roomId, objectId, category);

                if(!location) continue;

                const x = (location.x - center.x) / radiusX;
                const y = (location.y - center.y) / radiusY;
                const strength = darkness.lightStrength(Math.sqrt(x * x + y * y));

                if(strength > 0) strengths.set(instanceId, strength);
            }
        }

        return strengths;
    }

    private startZoom(scale: number, duration: number): void
    {
        this._zoomFrom = this.canvas?.scale ?? 1;
        this._zoomTo = scale;
        this._zoomDuration = Math.max(0, duration);
        this._zoomTime = 0;

        if(this._zoomDuration === 0) this.setScale(scale);
    }

    private finishZoomRestore(): void
    {
        this.restoreZoom();
        this._restoring = false;
        this.setState(CINEMATIC_CAMERA_FREE);
    }

    private restoreZoom(): void
    {
        const geometry = this.geometry;

        if(geometry) geometry.scale = this._savedGeometryScale;

        this.setScale(this._savedCanvasScale);
    }

    private setScale(scale: number): void
    {
        if(!Number.isFinite(scale) || scale <= 0) return;

        this._host.setCanvasScale(this._roomId, scale);
    }

    private currentFocus(): Point
    {
        const canvas = this.canvas;
        const scale = this.signedScale;
        const width = this.viewWidth;
        const height = this.viewHeight;

        return new Point((width / 2 - canvas.screenOffsetX) / scale - width / 2, (height / 2 - canvas.screenOffsetY) / scale - height / 2);
    }

    private setFocus(focus: Point): void
    {
        const canvas = this.canvas;
        const scale = this.signedScale;
        const width = this.viewWidth;
        const height = this.viewHeight;

        canvas.screenOffsetX = width / 2 - (focus.x + width / 2) * scale;
        canvas.screenOffsetY = height / 2 - (focus.y + height / 2) * scale;
    }

    /** Keeps the room centred when the view is resized while the camera is controlled. */
    private handleViewResize(canvas: IRoomRenderingCanvas, width: number, height: number): void
    {
        if(this._viewWidth && this._controlled && (width !== this._viewWidth || height !== this._viewHeight))
        {
            const scale = this.signedScale;

            canvas.screenOffsetX = canvas.screenOffsetX + (1 - scale) * (width - this._viewWidth) / 2;
            canvas.screenOffsetY = canvas.screenOffsetY + (1 - scale) * (height - this._viewHeight) / 2;
        }

        this._viewWidth = width;
        this._viewHeight = height;
    }

    private setState(state: ICinematicCameraState, engineControlled: boolean = state.controlled): void
    {
        this._state = Object.freeze({ ...state });
        this._host.setControl(this._roomId, engineControlled, this._state);

        GetEventDispatcher().dispatchEvent(new RoomEngineCinematicEvent(RoomEngineCinematicEvent.STATE_CHANGED, this._roomId));
    }

    private dispatchSpeech(type: string, operation: ICinematicOperation): void
    {
        GetEventDispatcher().dispatchEvent(new RoomEngineCinematicEvent(type, this._roomId, operation?.code ?? 0, operation ? [ ...operation.params ] : [], operation?.text ?? ''));
    }

    private ensureLayers(canvas: IRoomRenderingCanvas): void
    {
        if(this._layers && this._layersCanvas === canvas) return;

        this.disposeLayers();

        this._layers = new CinematicCameraLayers(canvas);
        this._layersCanvas = canvas;
    }

    private disposeLayers(): void
    {
        if(!this._layers) return;

        this._layers.dispose();
        this._layers = null;
        this._layersCanvas = null;
    }

    private get canvas(): IRoomRenderingCanvas
    {
        return this._host.getCanvas(this._roomId);
    }

    private get geometry(): IRoomGeometry
    {
        return this.canvas?.geometry ?? null;
    }

    private get geometryScale(): number
    {
        return this.geometry?.scale ?? 64;
    }

    private get signedScale(): number
    {
        const canvas = this.canvas;

        if(!canvas) return 1;

        return canvas.isFlipped ? -canvas.scale : canvas.scale;
    }

    private get viewWidth(): number
    {
        const canvas = this.canvas;

        return canvas ? canvas.width / (canvas.scale || 1) : 0;
    }

    private get viewHeight(): number
    {
        const canvas = this.canvas;

        return canvas ? canvas.height / (canvas.scale || 1) : 0;
    }
}
