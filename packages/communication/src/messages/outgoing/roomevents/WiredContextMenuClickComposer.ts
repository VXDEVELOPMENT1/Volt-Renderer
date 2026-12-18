import { IMessageComposer } from '@volt/api';

/** The target is the room index on a user menu, and the furni id on a furni menu (negative for a wall item). */
export class WiredContextMenuClickComposer implements IMessageComposer<ConstructorParameters<typeof WiredContextMenuClickComposer>>
{
    private _data: ConstructorParameters<typeof WiredContextMenuClickComposer>;

    constructor(isUserMenu: boolean, target: number, itemId: number)
    {
        this._data = [ isUserMenu, target, itemId ];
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
