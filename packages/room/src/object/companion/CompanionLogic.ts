import { IRoomObjectController, RoomObjectVariable } from '@volt/api';
import { Vector3d } from '@volt/utils';
import { RoomObjectLogicBase } from '../logic/RoomObjectLogicBase';
import { CompanionAssetLibrary } from './CompanionAssetLibrary';
import { CompanionEffects } from './CompanionEffects';
import { CompanionState } from './CompanionState';

export class CompanionLogic extends RoomObjectLogicBase
{
    private static SNAP_DISTANCE: number = 3.2;
    private static DEPTH_BEHIND: number = 0.55;
    private static SETTLE_TIME: number = 600;
    private static MINIMUM_DISTANCE: number = 0.8;

    private _state: CompanionState;
    private _owner: IRoomObjectController;
    private _position: Vector3d;
    private _target: Vector3d;
    private _initialized: boolean;
    private _initializedAt: number;
    private _lastTime: number;
    private _lastOwnerX: number;
    private _lastOwnerY: number;
    private _ownerMovingUntil: number;

    constructor()
    {
        super();

        this._state = new CompanionState();
        this._owner = null;
        this._position = new Vector3d();
        this._target = new Vector3d();
        this._initialized = false;
        this._initializedAt = 0;
        this._lastTime = -1;
        this._lastOwnerX = 0;
        this._lastOwnerY = 0;
        this._ownerMovingUntil = 0;
    }

    public configure(assetKey: string, ownerIndex: number, isOwn: boolean): void
    {
        this._state.assetKey = assetKey;
        this._state.ownerIndex = ownerIndex;
        this._state.isOwn = isOwn;
    }

    public setOwner(owner: IRoomObjectController): void
    {
        this._owner = owner;
    }

    public spawn(time: number, animate: boolean): void
    {
        this._state.spawnStart = time;
        this._state.spawnAnimated = animate;
        this._state.despawnStart = -1;
        this._state.despawnAnimated = false;
    }

    public despawn(time: number, animate: boolean): void
    {
        this._state.despawnStart = time;
        this._state.despawnAnimated = animate;
    }

    public reward(time: number, amount: number): void
    {
        this._state.rewardStart = time;
        this._state.rewardAmount = amount;
        this._state.rewardSerial++;
    }

    public dispose(): void
    {
        if(this._state.isOwn && this._owner && (CompanionEffects.focus === this._owner.getLocation())) CompanionEffects.focus = null;

        this._owner = null;

        super.dispose();
    }

    public update(time: number): void
    {
        super.update(time);

        const object = this.object;
        const owner = this._owner;

        if(!object || !owner) return;

        const ownerLocation = owner.getLocation();

        if(!ownerLocation) return;

        const state = this._state;

        if(state.isOwn) CompanionEffects.focus = ownerLocation;

        const assets = CompanionAssetLibrary.get(state.assetKey);
        const hover = (assets && assets.ready) ? assets.hover : null;
        const ownerDirection = owner.getDirection();
        const degrees = ownerDirection ? ownerDirection.x : 180;
        const direction = ((Math.round(degrees / 45) % 8) + 8) % 8;
        const posture = (owner.model && owner.model.getValue<string>(RoomObjectVariable.FIGURE_POSTURE)) || 'std';
        const dance = (owner.model && owner.model.getValue<number>(RoomObjectVariable.FIGURE_DANCE)) || 0;

        if((Math.abs(ownerLocation.x - this._lastOwnerX) > 0.0001) || (Math.abs(ownerLocation.y - this._lastOwnerY) > 0.0001) || (posture === 'mv')) this._ownerMovingUntil = time + 180;

        this._lastOwnerX = ownerLocation.x;
        this._lastOwnerY = ownerLocation.y;

        const ownerMoving = (time < this._ownerMovingUntil);

        if(posture === 'sit') state.posture = CompanionState.POSTURE_SIT;
        else if(posture === 'lay') state.posture = CompanionState.POSTURE_LAY;
        else if(dance > 0) state.posture = CompanionState.POSTURE_DANCE;
        else state.posture = CompanionState.POSTURE_STAND;

        const baseHeight = hover ? hover.height : 1.5;
        const distance = hover ? hover.followDistance : 0.9;
        const lateral = hover ? hover.lateralOffset : 0.7;
        let heightFactor = 1;
        let distanceFactor = 1;

        if(state.posture === CompanionState.POSTURE_SIT) heightFactor = 0.8;
        else if(state.posture === CompanionState.POSTURE_LAY)
        {
            heightFactor = 0.6;
            distanceFactor = 0.8;
        }

        const angle = ((direction - 2) * Math.PI) / 4;
        const forwardX = Math.cos(angle);
        const forwardY = Math.sin(angle);
        let offsetX = (-forwardX * distance * distanceFactor) + (-forwardY * lateral);
        let offsetY = (-forwardY * distance * distanceFactor) + (forwardX * lateral);
        const depth = offsetX + offsetY;

        if(depth > -CompanionLogic.DEPTH_BEHIND)
        {
            const shift = (depth + CompanionLogic.DEPTH_BEHIND) / 2;

            offsetX -= shift;
            offsetY -= shift;

            const minimum = distance * distanceFactor * CompanionLogic.MINIMUM_DISTANCE;
            const along = (offsetX + offsetY) * Math.SQRT1_2;
            const squared = (offsetX * offsetX) + (offsetY * offsetY);

            if(squared < (minimum * minimum))
            {
                const extra = (along + Math.sqrt((along * along) - squared + (minimum * minimum))) * Math.SQRT1_2;

                offsetX -= extra;
                offsetY -= extra;
            }
        }

        state.hoverHeight = baseHeight * heightFactor;

        this._target.x = ownerLocation.x + offsetX;
        this._target.y = ownerLocation.y + offsetY;
        this._target.z = ownerLocation.z + state.hoverHeight;

        const delta = (this._lastTime < 0) ? 0 : Math.min(250, Math.max(0, time - this._lastTime));

        this._lastTime = time;

        const dx = this._target.x - this._position.x;
        const dy = this._target.y - this._position.y;
        const dz = this._target.z - this._position.z;
        const gap = Math.sqrt((dx * dx) + (dy * dy));

        if(!this._initialized || (gap > CompanionLogic.SNAP_DISTANCE))
        {
            if(this._initialized && ((time - this._initializedAt) > CompanionLogic.SETTLE_TIME)) state.teleportAt = time;
            if(!this._initialized) this._initializedAt = time;

            this._position.x = this._target.x;
            this._position.y = this._target.y;
            this._position.z = this._target.z;
            state.velocityX = 0;
            state.velocityY = 0;
            this._initialized = true;
        }
        else if(delta > 0)
        {
            const smoothing = ownerMoving ? 150 : 280;
            const factor = 1 - Math.exp(-delta / smoothing);
            const verticalFactor = 1 - Math.exp(-delta / 120);
            const stepX = dx * factor;
            const stepY = dy * factor;

            this._position.x += stepX;
            this._position.y += stepY;
            this._position.z += dz * verticalFactor;
            state.velocityX = stepX / delta;
            state.velocityY = stepY / delta;
        }

        const speed = Math.sqrt((state.velocityX * state.velocityX) + (state.velocityY * state.velocityY));

        state.moving = ownerMoving || (speed > 0.0007);
        state.direction = direction;

        object.setLocation(this._position);
    }

    public get state(): CompanionState
    {
        return this._state;
    }

    public get owner(): IRoomObjectController
    {
        return this._owner;
    }
}
