import { IRoomObjectSprite } from '@volt/api';
import { GetTickerTime } from '@volt/utils';
import { AvatarGlitchFilter } from '../AvatarGlitchFilter';
import { IAvatarAddition } from './IAvatarAddition';

export class AuraFilterAddition implements IAvatarAddition
{
    private _id: number;
    private _filter: AvatarGlitchFilter;

    constructor(id: number, filter: AvatarGlitchFilter)
    {
        this._id = id;
        this._filter = filter;
    }

    public dispose(): void
    {
        this._filter = null;
    }

    public update(sprite: IRoomObjectSprite, scale: number): void
    {
        if(sprite) sprite.visible = false;
    }

    public animate(sprite: IRoomObjectSprite): boolean
    {
        if(sprite) sprite.visible = false;

        if(!this._filter) return false;

        return this._filter.tick(GetTickerTime());
    }

    public get id(): number
    {
        return this._id;
    }
}
