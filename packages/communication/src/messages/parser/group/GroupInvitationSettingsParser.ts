import { IMessageDataWrapper, IMessageParser } from '@volt/api';

/** mode: 0 friends, 1 users in my relationship status, 2 nobody. */
export class GroupInvitationSettingsParser implements IMessageParser
{
    private _resultCode: number;
    private _mode: number;

    public flush(): boolean
    {
        this._resultCode = 0;
        this._mode = 0;

        return true;
    }

    public parse(wrapper: IMessageDataWrapper): boolean
    {
        if(!wrapper) return false;

        this._resultCode = wrapper.readInt();
        this._mode = wrapper.readInt();

        return true;
    }

    public get resultCode(): number
    {
        return this._resultCode;
    }

    public get mode(): number
    {
        return this._mode;
    }
}
