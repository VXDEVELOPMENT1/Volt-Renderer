import { IMessageDataWrapper, IMessageParser } from '@volt/api';

export class WiredPlayTraxSoundParser implements IMessageParser
{
    private _roomId: number;
    private _sampleId: number;

    public flush(): boolean
    {
        this._roomId = 0;
        this._sampleId = 0;

        return true;
    }

    public parse(wrapper: IMessageDataWrapper): boolean
    {
        if(!wrapper) return false;

        this._roomId = wrapper.readInt();
        this._sampleId = wrapper.readInt();

        return true;
    }

    public get roomId(): number
    {
        return this._roomId;
    }

    public get sampleId(): number
    {
        return this._sampleId;
    }
}
