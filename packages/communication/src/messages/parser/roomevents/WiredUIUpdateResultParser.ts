import { IMessageDataWrapper, IMessageParser } from '@volt/api';

/** Error code 0 means saved. Any other code has the text `wired.ui.error.<code>`. */
export class WiredUIUpdateResultParser implements IMessageParser
{
    private _furniId: number;
    private _errorCode: number;

    public flush(): boolean
    {
        this._furniId = 0;
        this._errorCode = 0;

        return true;
    }

    public parse(wrapper: IMessageDataWrapper): boolean
    {
        if(!wrapper) return false;

        this._furniId = wrapper.readInt();
        this._errorCode = wrapper.readInt();

        return true;
    }

    public get furniId(): number
    {
        return this._furniId;
    }

    public get errorCode(): number
    {
        return this._errorCode;
    }
}
