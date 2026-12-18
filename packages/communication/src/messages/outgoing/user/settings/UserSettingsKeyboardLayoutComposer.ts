import { IMessageComposer } from '@volt/api';

/**
 * Keyboard layout for wired keyboard windows: 0 QWERTY, 1 AZERTY, 2 QWERTZ.
 */
export class UserSettingsKeyboardLayoutComposer implements IMessageComposer<ConstructorParameters<typeof UserSettingsKeyboardLayoutComposer>>
{
    private _data: ConstructorParameters<typeof UserSettingsKeyboardLayoutComposer>;

    constructor(layout: number)
    {
        this._data = [ layout ];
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
