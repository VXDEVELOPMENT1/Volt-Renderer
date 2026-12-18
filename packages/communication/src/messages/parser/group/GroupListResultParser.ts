import { IMessageDataWrapper, IMessageParser } from '@volt/api';
import { GroupListEntry } from './utils';

export class GroupListResultParser implements IMessageParser
{
    private _requestId: number;
    private _resultCode: number;
    private _listType: number;
    private _chunkIndex: number;
    private _pageSize: number;
    private _normalizedQuery: string;
    private _totalResults: number;
    private _entries: GroupListEntry[];

    public flush(): boolean
    {
        this._requestId = 0;
        this._resultCode = 0;
        this._listType = 0;
        this._chunkIndex = 0;
        this._pageSize = 0;
        this._normalizedQuery = '';
        this._totalResults = 0;
        this._entries = [];

        return true;
    }

    public parse(wrapper: IMessageDataWrapper): boolean
    {
        if(!wrapper) return false;

        this._requestId = wrapper.readInt();
        this._resultCode = wrapper.readInt();
        this._listType = wrapper.readInt();
        this._chunkIndex = wrapper.readInt();
        this._pageSize = wrapper.readInt();
        this._normalizedQuery = wrapper.readString();
        this._totalResults = wrapper.readInt();

        const count = wrapper.readInt();

        for(let i = 0; i < count; i++) this._entries.push(new GroupListEntry(wrapper, this._listType));

        return true;
    }

    public get requestId(): number
    {
        return this._requestId;
    }

    public get resultCode(): number
    {
        return this._resultCode;
    }

    public get listType(): number
    {
        return this._listType;
    }

    public get chunkIndex(): number
    {
        return this._chunkIndex;
    }

    public get pageSize(): number
    {
        return this._pageSize;
    }

    public get normalizedQuery(): string
    {
        return this._normalizedQuery;
    }

    public get totalResults(): number
    {
        return this._totalResults;
    }

    public get entries(): GroupListEntry[]
    {
        return this._entries;
    }
}
