import { IMessageComposer } from '@volt/api';
import { Byte } from '../../../codec/Byte';

/** Claims one vault category, or every category with -1. */
export class ClaimIncomeRewardComposer implements IMessageComposer<[Byte]>
{
    private _data: [Byte];

    constructor(rewardCategory: number)
    {
        this._data = [new Byte(rewardCategory)];
    }

    public getMessageArray()
    {
        return this._data;
    }

    public dispose(): void
    {
        return;
    }
}
