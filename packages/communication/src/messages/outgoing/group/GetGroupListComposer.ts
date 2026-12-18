import { IMessageComposer } from '@volt/api';

export class GetGroupListComposer implements IMessageComposer<ConstructorParameters<typeof GetGroupListComposer>>
{
    private _data: ConstructorParameters<typeof GetGroupListComposer>;

    constructor(requestId: number, listType: number, chunkIndex: number, pageSize: number, query: string)
    {
        this._data = [ requestId, listType, chunkIndex, pageSize, query ];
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
