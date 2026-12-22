import { IMessageComposer } from '@volt/api';

export class NavigatorAddCollapsedCategoryComposer implements IMessageComposer<ConstructorParameters<typeof NavigatorAddCollapsedCategoryComposer>>
{
    private _data: ConstructorParameters<typeof NavigatorAddCollapsedCategoryComposer>;

    constructor(searchCode: string)
    {
        this._data = [searchCode];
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
