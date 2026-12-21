import { IMessageComposer } from '@volt/api';

export class SelfDonationMessageComposer implements IMessageComposer<ConstructorParameters<typeof SelfDonationMessageComposer>>
{
    private _data: ConstructorParameters<typeof SelfDonationMessageComposer>;

    constructor(isWallItem: boolean, typeId: number, legacyPosterId: string = '', amount: number = 1, extraParam: string = '')
    {
        this._data = [isWallItem, typeId, legacyPosterId, amount, extraParam];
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
