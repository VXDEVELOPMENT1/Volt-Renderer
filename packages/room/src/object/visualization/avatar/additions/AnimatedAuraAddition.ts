import { AlphaTolerance, AvatarAction, IRoomObjectSprite } from '@volt/api';
import { GetTickerTime } from '@volt/utils';
import { AvatarVisualization } from '../AvatarVisualization';
import { AnimatedAuraFrames, IAnimatedAuraFrameSet } from './AnimatedAuraFrames';
import { IAvatarAddition } from './IAvatarAddition';

export class AnimatedAuraAddition implements IAvatarAddition
{
    private static FLOOR_DEPTH: number = 1.01;
    private static BACK_DEPTH: number = 0.1;
    private static FRONT_DEPTH: number = -0.03;
    private static FLOOR_OFFSET_Y: number = 4;
    private static SIT_OFFSET_Y: number = 17;
    private static SMALL_SIT_OFFSET_Y: number = 9;
    private static PHASE_STEP: number = 7;

    private _id: number;
    private _visualization: AvatarVisualization;
    private _type: string;
    private _layer: number;
    private _frames: IAnimatedAuraFrameSet;
    private _frame: number;
    private _visible: boolean;

    constructor(id: number, visualization: AvatarVisualization, type: string, layer: number)
    {
        this._id = id;
        this._visualization = visualization;
        this._type = type;
        this._layer = layer;
        this._frames = null;
        this._frame = -1;
        this._visible = false;
    }

    public dispose(): void
    {
        this._visualization = null;
        this._frames = null;
    }

    public update(sprite: IRoomObjectSprite, scale: number): void
    {
        if(!sprite || !this._visualization) return;

        const small = (scale < 48);
        const posture = this._visualization.posture;

        this._visible = ((posture === AvatarAction.POSTURE_STAND) || (posture === AvatarAction.POSTURE_WALK) || ((posture === AvatarAction.POSTURE_SIT) && this._visualization.canStandUp));
        this._frames = AnimatedAuraFrames.getFrames(this._type, this._layer, small);
        this._frame = -1;

        if(!this._visible || !this._frames)
        {
            sprite.visible = false;

            return;
        }

        let offsetY = this._frames.offsetY;

        if(this._layer === AnimatedAuraFrames.LAYER_FLOOR) offsetY += (small ? (AnimatedAuraAddition.FLOOR_OFFSET_Y / 2) : AnimatedAuraAddition.FLOOR_OFFSET_Y);

        if(posture === AvatarAction.POSTURE_SIT) offsetY += (small ? AnimatedAuraAddition.SMALL_SIT_OFFSET_Y : AnimatedAuraAddition.SIT_OFFSET_Y);

        sprite.offsetX = this._frames.offsetX;
        sprite.offsetY = offsetY;
        sprite.alpha = 255;
        sprite.alphaTolerance = AlphaTolerance.MATCH_NOTHING;
        sprite.relativeDepth = this.depth;

        this.animate(sprite);
    }

    public animate(sprite: IRoomObjectSprite): boolean
    {
        if(!sprite) return false;

        if(!this._visible || !this._frames)
        {
            sprite.visible = false;

            return false;
        }

        const object = (this._visualization ? this._visualization.object : null);
        const phase = ((object ? Math.abs(object.id) : 0) * AnimatedAuraAddition.PHASE_STEP);
        const count = this._frames.textures.length;
        const frame = ((Math.floor(GetTickerTime() / (this._frames.frameTime || AnimatedAuraFrames.FRAME_TIME)) + phase) % count);

        sprite.visible = true;

        if(frame === this._frame) return false;

        this._frame = frame;

        sprite.texture = this._frames.textures[frame];

        return true;
    }

    private get depth(): number
    {
        if(this._layer === AnimatedAuraFrames.LAYER_FLOOR) return AnimatedAuraAddition.FLOOR_DEPTH;

        if(this._layer === AnimatedAuraFrames.LAYER_BACK) return AnimatedAuraAddition.BACK_DEPTH;

        return AnimatedAuraAddition.FRONT_DEPTH;
    }

    public get id(): number
    {
        return this._id;
    }
}
