import { IMessageDataWrapper, IMessageParser } from '@volt/api';
import { GroupSummary } from './utils';

/** action: 0 accept, 1 reject, 2 cancel, 3 reject all. */
export class GroupInvitationActionResultParser implements IMessageParser
{
    private _invitationId: number;
    private _groupId: number;
    private _action: number;
    private _resultCode: number;
    private _keepInvitation: boolean;
    private _hasPendingCount: boolean;
    private _pendingCount: number;
    private _group: GroupSummary;

    public flush(): boolean
    {
        this._invitationId = 0;
        this._groupId = 0;
        this._action = 0;
        this._resultCode = 0;
        this._keepInvitation = false;
        this._hasPendingCount = false;
        this._pendingCount = 0;
        this._group = null;

        return true;
    }

    public parse(wrapper: IMessageDataWrapper): boolean
    {
        if(!wrapper) return false;

        this._invitationId = wrapper.readInt();
        this._groupId = wrapper.readInt();
        this._action = wrapper.readInt();
        this._resultCode = wrapper.readInt();
        this._keepInvitation = wrapper.readBoolean();
        this._hasPendingCount = wrapper.readBoolean();

        if(this._hasPendingCount) this._pendingCount = wrapper.readInt();

        if(wrapper.readBoolean()) this._group = new GroupSummary(wrapper);

        return true;
    }

    public get invitationId(): number
    {
        return this._invitationId;
    }

    public get groupId(): number
    {
        return this._groupId;
    }

    public get action(): number
    {
        return this._action;
    }

    public get resultCode(): number
    {
        return this._resultCode;
    }

    public get keepInvitation(): boolean
    {
        return this._keepInvitation;
    }

    public get hasPendingCount(): boolean
    {
        return this._hasPendingCount;
    }

    public get pendingCount(): number
    {
        return this._pendingCount;
    }

    public get group(): GroupSummary
    {
        return this._group;
    }
}
