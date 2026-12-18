import { IMessageDataWrapper, IMessageParser } from '@volt/api';

export class GroupInvitationCountParser implements IMessageParser
{
    private _pendingCount: number;

    public flush(): boolean
    {
        this._pendingCount = 0;

        return true;
    }

    public parse(wrapper: IMessageDataWrapper): boolean
    {
        if(!wrapper) return false;

        this._pendingCount = wrapper.readInt();

        return true;
    }

    public get pendingCount(): number
    {
        return this._pendingCount;
    }
}
