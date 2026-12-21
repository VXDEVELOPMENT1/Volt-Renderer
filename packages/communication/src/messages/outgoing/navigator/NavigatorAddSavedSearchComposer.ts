import { IMessageComposer } from '@volt/api';

export class NavigatorAddSavedSearchComposer implements IMessageComposer<ConstructorParameters<typeof NavigatorAddSavedSearchComposer>>
{
    private _data: ConstructorParameters<typeof NavigatorAddSavedSearchComposer>;

    constructor(searchCode: string, filter: string)
    {
        this._data = [searchCode, filter];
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
