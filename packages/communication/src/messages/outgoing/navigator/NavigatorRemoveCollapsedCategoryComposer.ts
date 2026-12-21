import { IMessageComposer } from '@volt/api';

export class NavigatorRemoveCollapsedCategoryComposer implements IMessageComposer<ConstructorParameters<typeof NavigatorRemoveCollapsedCategoryComposer>>
{
    private _data: ConstructorParameters<typeof NavigatorRemoveCollapsedCategoryComposer>;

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
