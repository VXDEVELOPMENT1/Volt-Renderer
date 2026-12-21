import { IMessageComposer } from '@volt/api';

export class NavigatorSearchCodeViewModeComposer implements IMessageComposer<ConstructorParameters<typeof NavigatorSearchCodeViewModeComposer>>
{
    private _data: ConstructorParameters<typeof NavigatorSearchCodeViewModeComposer>;

    constructor(searchCode: string, viewMode: number)
    {
        this._data = [searchCode, viewMode];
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
