import { IMessageDataWrapper, IMessageParser } from '@volt/api';

export class GroupInvitationSentParser implements IMessageParser
{
    private _groupId: number;
    private _userId: number;
    private _resultCode: number;

    public flush(): boolean
    {
        this._groupId = 0;
        this._userId = 0;
        this._resultCode = 0;

        return true;
    }

    public parse(wrapper: IMessageDataWrapper): boolean
    {
        if(!wrapper) return false;

        this._groupId = wrapper.readInt();
        this._userId = wrapper.readInt();
        this._resultCode = wrapper.readInt();

        return true;
    }

    public get groupId(): number
    {
        return this._groupId;
    }

    public get userId(): number
    {
        return this._userId;
    }

    public get resultCode(): number
    {
        return this._resultCode;
    }
}
