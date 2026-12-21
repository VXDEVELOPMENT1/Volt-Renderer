import { IMessageComposer } from '@volt/api';

export class NavigatorWindowPreferencesComposer implements IMessageComposer<ConstructorParameters<typeof NavigatorWindowPreferencesComposer>>
{
    private _data: ConstructorParameters<typeof NavigatorWindowPreferencesComposer>;

    constructor(x: number, y: number, width: number, height: number, leftPaneHidden: boolean, resultsMode: number)
    {
        this._data = [x, y, width, height, leftPaneHidden, resultsMode];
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
