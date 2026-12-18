import { IMessageDataWrapper, IMessageParser } from '@volt/api';

/** Result 0 means the server accepted the input. */
export class WiredUIInputResultParser implements IMessageParser
{
    private _furniId: number;
    private _requestId: number;
    private _inputName: string;
    private _result: number;
    private _value: string;

    public flush(): boolean
    {
        this._furniId = 0;
        this._requestId = 0;
        this._inputName = '';
        this._result = 0;
        this._value = '';

        return true;
    }

    public parse(wrapper: IMessageDataWrapper): boolean
    {
        if(!wrapper) return false;

        this._furniId = wrapper.readInt();
        this._requestId = wrapper.readInt();
        this._inputName = wrapper.readString();
        this._result = wrapper.readInt();
        this._value = wrapper.readString();

        return true;
    }

    public get furniId(): number
    {
        return this._furniId;
    }

    public get requestId(): number
    {
        return this._requestId;
    }

    public get inputName(): string
    {
        return this._inputName;
    }

    public get result(): number
    {
        return this._result;
    }

    public get value(): string
    {
        return this._value;
    }
}
